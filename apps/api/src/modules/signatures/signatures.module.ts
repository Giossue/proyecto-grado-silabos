import { Module } from "@nestjs/common"
import { SignatureAuthoritiesController } from "./signature-authorities.controller"
import { SignatureVerificationController } from "./signature-verification.controller"

@Module({ controllers: [SignatureVerificationController, SignatureAuthoritiesController] })
export class SignaturesModule {}
