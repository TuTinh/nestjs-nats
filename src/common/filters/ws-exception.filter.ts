import { Catch, ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { Socket } from 'socket.io';

@Catch()
export class WsExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const client = host.switchToWs().getClient<Socket>();

    const error =
      exception instanceof WsException
        ? exception.getError()
        : exception instanceof Error
          ? exception.message
          : 'Internal server error';

    const errorResponse = {
      status: 'error',
      message:
        typeof error === 'string' ? error : (error as any).message || error,
      timestamp: new Date().toISOString(),
    };

    console.error('WebSocket Exception:', {
      ...errorResponse,
      stack: exception instanceof Error ? exception.stack : undefined,
    });

    client.emit('error', errorResponse);
  }
}
