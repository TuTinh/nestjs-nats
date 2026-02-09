import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { ConfigService } from '@nestjs/config';
import { verify } from 'jsonwebtoken';
import { JwksClient } from 'jwks-rsa';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class WsJwtAuthGuard implements CanActivate {
  private jwksClient: JwksClient;

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {
    const keycloakUrl = configService.get('KEYCLOAK_URL');
    const realm = configService.get('KEYCLOAK_REALM');

    this.jwksClient = new JwksClient({
      jwksUri: `${keycloakUrl}/realms/${realm}/protocol/openid-connect/certs`,
      cache: true,
      rateLimit: true,
    });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      const client = context.switchToWs().getClient();
      const token = this.extractTokenFromHandshake(client);

      if (!token) {
        throw new WsException('No token provided');
      }

      const decoded = await this.verifyToken(token);

      // Find or create user
      let user = await this.prisma.user.findUnique({
        where: { keycloakId: decoded.sub },
      });

      if (!user) {
        user = await this.prisma.user.create({
          data: {
            keycloakId: decoded.sub,
            username: decoded.preferred_username || decoded.sub,
            email: decoded.email || `${decoded.sub}@example.com`,
            avatar: decoded.picture || null,
          },
        });
      }

      client.user = user;
      return true;
    } catch (error) {
      throw new WsException('Unauthorized');
    }
  }

  private extractTokenFromHandshake(client: any): string | null {
    const authHeader =
      client.handshake?.headers?.authorization || client.handshake?.auth?.token;

    if (!authHeader) return null;

    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7);
    }

    return authHeader;
  }

  private async verifyToken(token: string): Promise<any> {
    return new Promise((resolve, reject) => {
      const decoded: any = verify(token, this.getKey.bind(this), {
        algorithms: ['RS256'],
      });

      if (!decoded) {
        reject(new Error('Invalid token'));
      }

      resolve(decoded);
    });
  }

  private async getKey(header: any, callback: any) {
    try {
      const key = await this.jwksClient.getSigningKey(header.kid);
      const signingKey = key.getPublicKey();
      callback(null, signingKey);
    } catch (error) {
      callback(error);
    }
  }
}
