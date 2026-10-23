import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppConfig } from '../../config/index.js';
import { ApiDoc } from '../../core/openapi/index.js';
import {
  AllowPasswordChange,
  AuthenticatedOnly,
  CurrentIdentity,
  PublicRoute,
  UnsafeIpRateLimit,
} from './identity.context.js';
import {
  ChangePasswordDto,
  IdentityResponseDto,
  LoginDto,
} from './dto/identity.dto.js';
import { IdentityService } from './identity.service.js';
import type { SessionIdentity } from './persistence/identity.repository.js';

@ApiTags('Auth')
@Controller('auth')
@UnsafeIpRateLimit(40)
export class IdentityController {
  constructor(
    private readonly identity: IdentityService,
    private readonly config: AppConfig,
  ) {}

  @Post('login')
  @PublicRoute()
  @HttpCode(200)
  @ApiDoc({
    summary: 'Войти',
    public: true,
    response: {
      status: 200,
      description: 'Сессия создана.',
      type: IdentityResponseDto,
    },
    errors: [
      { status: 400, description: 'Некорректные данные.' },
      { status: 401, description: 'Неверные данные для входа.' },
      { status: 403, description: 'Запрос с недоверенного источника.' },
      { status: 429, description: 'Слишком много попыток.' },
    ],
  })
  async login(
    @Body() dto: LoginDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<IdentityResponseDto> {
    const { token, identity } = await this.identity.login(
      dto.email,
      dto.password,
    );
    await this.identity.logout(request.cookies[this.config.sessionCookieName]);
    reply.setCookie(this.config.sessionCookieName, token, {
      httpOnly: true,
      secure: this.config.secureCookie,
      sameSite: 'lax',
      path: '/',
      maxAge: this.config.sessionHours * 3600,
    });
    return identity;
  }

  @Get('me')
  @AllowPasswordChange()
  @AuthenticatedOnly()
  @ApiCookieAuth('session')
  @ApiDoc({
    summary: 'Текущий пользователь',
    response: {
      status: 200,
      description: 'Проверенная сессия.',
      type: IdentityResponseDto,
    },
    errors: [{ status: 401, description: 'Нужен вход.' }],
  })
  me(@CurrentIdentity() identity: SessionIdentity): IdentityResponseDto {
    return identity;
  }

  @Post('logout')
  @PublicRoute()
  @HttpCode(204)
  @ApiDoc({
    summary: 'Выйти',
    public: true,
    response: { status: 204, description: 'Сессия отозвана.' },
    errors: [
      { status: 403, description: 'Запрос с недоверенного источника.' },
      { status: 429, description: 'Слишком много запросов.' },
    ],
  })
  async logout(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    await this.identity.logout(request.cookies[this.config.sessionCookieName]);
    this.clearCookie(reply);
  }

  @Post('password')
  @AllowPasswordChange()
  @AuthenticatedOnly()
  @ApiCookieAuth('session')
  @HttpCode(204)
  @ApiDoc({
    summary: 'Сменить пароль и завершить все сессии',
    response: {
      status: 204,
      description: 'Пароль изменён; требуется новый вход.',
    },
    errors: [
      { status: 400, description: 'Некорректный новый пароль.' },
      { status: 401, description: 'Нужен вход или неверный текущий пароль.' },
      { status: 403, description: 'Запрос с недоверенного источника.' },
      { status: 429, description: 'Слишком много попыток.' },
    ],
  })
  async password(
    @CurrentIdentity() identity: SessionIdentity,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    await this.identity.changePassword(
      identity,
      dto.currentPassword,
      dto.newPassword,
    );
    this.clearCookie(reply);
  }

  private clearCookie(reply: FastifyReply): void {
    reply.clearCookie(this.config.sessionCookieName, {
      path: '/',
      httpOnly: true,
      secure: this.config.secureCookie,
      sameSite: 'lax',
    });
  }
}
