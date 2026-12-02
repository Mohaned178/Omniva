import { Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrorSchema, DeviceIdSchema, DeviceListSchema, type Device } from '@omniva/schemas';
import { ApiSchemaParam } from '../../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import type { SignedInUser } from '../authentication.js';
import type { ClientContext } from '../client-context.js';
import { CurrentClient } from '../current-client.decorator.js';
import { CurrentUser } from '../current-user.decorator.js';
import { Devices } from './devices.js';

const DEVICE_ID_PARAM = 'deviceId';

/** The Devices the user is signed in on, and signing them out. */
@ApiTags('security')
@Controller('security/devices')
export class DevicesController {
  constructor(private readonly devices: Devices) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ operationId: 'listDevices', summary: 'Every Device the user is signed in on' })
  @ApiZodResponse({ status: HttpStatus.OK, description: 'Devices', schema: DeviceListSchema })
  async listDevices(
    @CurrentUser() user: SignedInUser,
    @CurrentClient() client: ClientContext,
  ): Promise<Device[]> {
    return this.devices.list(user, client);
  }

  @Delete(`:${DEVICE_ID_PARAM}`)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'signOutDevice', summary: 'Sign one Device out' })
  @ApiSchemaParam(DEVICE_ID_PARAM, DeviceIdSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Signed out' })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'The user is not signed in on such a Device',
    schema: ApiErrorSchema,
  })
  async signOutDevice(
    @CurrentUser() user: SignedInUser,
    @Param(DEVICE_ID_PARAM) deviceId: string,
    @CurrentClient() client: ClientContext,
  ): Promise<void> {
    await this.devices.signOut(user, deviceId, client);
  }

  @Post('sign-out-others')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'signOutOtherDevices',
    summary: 'Sign every Device out except this one',
  })
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Signed out' })
  async signOutOtherDevices(
    @CurrentUser() user: SignedInUser,
    @CurrentClient() client: ClientContext,
  ): Promise<void> {
    await this.devices.signOutOthers(user, client);
  }
}
