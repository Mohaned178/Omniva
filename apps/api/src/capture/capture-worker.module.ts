import { Module } from '@nestjs/common';
import { SenderVerificationHandler } from './email-forwarding/sender-verification-handler.js';

/** Capture & Ingestion, worker side: emails the links that verify forwarding senders. */
@Module({ providers: [SenderVerificationHandler] })
export class CaptureWorkerModule {}
