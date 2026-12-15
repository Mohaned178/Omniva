import { Controller, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  EmailVerificationRequestSchema,
  EmailVerificationResendSchema,
  PasskeySignInRequestSchema,
  SecondFactorProofSchema,
  SignInChallengeSchema,
  SignInRequestSchema,
  SignUpRequestSchema,
  WebAuthnDataSchema,
  type EmailVerificationRequest,
  type EmailVerificationResend,
  type PasskeySignInRequest,
  type SecondFactorProof,
  type SignInChallenge,
  type SignInRequest,
  type SignUpRequest,
  type WebAuthnData,
} from '@omniva/schemas';
import type { Request, Response } from 'express';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../platform/http/zod-body.js';
import { Authentication } from './authentication.js';
import type { ClientContext } from './client-context.js';
import { CurrentClient } from './current-client.decorator.js';
import { passOnCookies } from './pass-on-cookies.js';
import { Public } from './public.decorator.js';
import { requestHeaders } from './signed-in-request.js';

/** Signing up, verifying an email address, signing in and out. */
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authentication: Authentication) {}

  @Public()
  @Post('sign-up')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ operationId: 'signUp', summary: 'Sign up with an email address and password' })
  @ApiZodBody(SignUpRequestSchema)
  @ApiResponse({
    status: HttpStatus.ACCEPTED,
    description: 'A verification link is on its way, whether or not the address was new',
  })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.TOO_MANY_REQUESTS,
    description: 'Too many sign-ups from this internet address lately',
    schema: ApiErrorSchema,
  })
  async signUp(
    @ZodBody(SignUpRequestSchema) body: SignUpRequest,
    @CurrentClient() client: ClientContext,
  ): Promise<void> {
    await this.authentication.signUp(body, client);
  }

  @Public()
  @Post('email-verification')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'verifyEmail',
    summary: 'Confirm an email address with the emailed token: sign in, or move to a new address',
  })
  @ApiZodBody(EmailVerificationRequestSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Verified' })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'The token is invalid or expired',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.CONFLICT,
    description: 'The token is genuine, but its address was verified already',
    schema: ApiErrorSchema,
  })
  async verifyEmail(
    @ZodBody(EmailVerificationRequestSchema) { token }: EmailVerificationRequest,
    @CurrentClient() client: ClientContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    passOnCookies(await this.authentication.verifyEmail(token, client), response);
  }

  @Public()
  @Post('email-verification/resend')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    operationId: 'resendEmailVerification',
    summary: 'Email a fresh verification link to an address that has not verified yet',
  })
  @ApiZodBody(EmailVerificationResendSchema)
  @ApiResponse({
    status: HttpStatus.ACCEPTED,
    description: 'A link is on its way if the address is waiting to be verified',
  })
  @ApiZodResponse({
    status: HttpStatus.TOO_MANY_REQUESTS,
    description: 'Too many requests from this internet address lately',
    schema: ApiErrorSchema,
  })
  async resendEmailVerification(
    @ZodBody(EmailVerificationResendSchema) body: EmailVerificationResend,
    @CurrentClient() client: ClientContext,
  ): Promise<void> {
    await this.authentication.resendVerification(body, client);
  }

  @Public()
  @Post('sign-in')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'signIn', summary: 'Sign in with email address and password' })
  @ApiZodBody(SignInRequestSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Signed in' })
  @ApiZodResponse({
    status: HttpStatus.ACCEPTED,
    description: 'The password is right; the Second factor is still to come',
    schema: SignInChallengeSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'The email address or password is not right',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'The email address is not verified yet; a new link has been sent',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.TOO_MANY_REQUESTS,
    description: 'Sign-in to the address is paused, or this internet address tried too often',
    schema: ApiErrorSchema,
  })
  async signIn(
    @ZodBody(SignInRequestSchema) body: SignInRequest,
    @CurrentClient() client: ClientContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SignInChallenge | undefined> {
    const { isSecondFactorRequired, cookies } = await this.authentication.signIn(body, client);
    passOnCookies(cookies, response);
    if (!isSecondFactorRequired) return undefined;
    response.status(HttpStatus.ACCEPTED);
    return { secondFactorRequired: true };
  }

  @Public()
  @Post('sign-in/second-factor')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'completeSignInWithSecondFactor',
    summary: 'Finish signing in with the authenticator app’s code or a Recovery code',
  })
  @ApiZodBody(SecondFactorProofSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Signed in' })
  @ApiZodResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'The code is not right, or the password was not given first',
    schema: ApiErrorSchema,
  })
  async completeSignInWithSecondFactor(
    @ZodBody(SecondFactorProofSchema) body: SecondFactorProof,
    @CurrentClient() client: ClientContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    passOnCookies(await this.authentication.completeSecondFactor(body, client), response);
  }

  @Public()
  @Post('passkey-sign-in/options')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'getPasskeySignInOptions',
    summary: 'Options for the browser to sign in with a Passkey',
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'WebAuthn request options',
    schema: WebAuthnDataSchema,
  })
  async getPasskeySignInOptions(
    @CurrentClient() client: ClientContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<WebAuthnData> {
    const { options, cookies } = await this.authentication.passkeySignInOptions(client);
    passOnCookies(cookies, response);
    return options;
  }

  @Public()
  @Post('passkey-sign-in')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'signInWithPasskey', summary: 'Sign in with a Passkey' })
  @ApiZodBody(PasskeySignInRequestSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Signed in' })
  @ApiZodResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'The passkey is not one of an account’s, or its answer is not genuine',
    schema: ApiErrorSchema,
  })
  async signInWithPasskey(
    @ZodBody(PasskeySignInRequestSchema) body: PasskeySignInRequest,
    @CurrentClient() client: ClientContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    passOnCookies(await this.authentication.signInWithPasskey(body.response, client), response);
  }

  @Post('sign-out')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'signOut', summary: 'End the current session' })
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Signed out' })
  async signOut(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    passOnCookies(await this.authentication.signOut(requestHeaders(request)), response);
  }
}
