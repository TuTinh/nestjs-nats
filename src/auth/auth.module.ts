import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { JwtStrategy } from './jwt.strategy';
import { JwtAuthGuard } from './jwt-auth.guard';
import { WsJwtAuthGuard } from './ws-jwt.guard';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({}), // Empty config as we use Keycloak's public key
  ],
  providers: [JwtStrategy, JwtAuthGuard, WsJwtAuthGuard],
  exports: [JwtAuthGuard, WsJwtAuthGuard, PassportModule],
})
export class AuthModule {}
