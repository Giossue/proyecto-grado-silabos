import { Module } from "@nestjs/common"
import { SignatureVerificationController } from "./signature-verification.controller"

@Module({ controllers: [SignatureVerificationController] })
export class SignaturesModule {}
