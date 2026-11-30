import { IsNumber, Min, IsEnum, IsOptional, IsString } from "class-validator";

export class UpdateOrderStatusDto {
  @IsOptional() @IsEnum(["PENDING","AWAITING_PAYMENT","PAID","PROCESSING","SHIPPED","DELIVERED","CANCELLED","REFUNDED","RETURN_REQUESTED"]) status?: string;
  @IsOptional() @IsEnum(["PENDING","AUTHORIZED","PAID","FAILED","REFUNDED"]) paymentStatus?: string;
  @IsOptional() @IsString() note?: string;
}
export class CreateOrderNoteDto { @IsString() body!: string; }
export class CreateShipmentDto {
  @IsOptional() @IsString() carrier?: string;
  @IsOptional() @IsString() service?: string;
  @IsOptional() @IsString() trackingNumber?: string;
  @IsOptional() @IsEnum(["PENDING","PROCESSING","SHIPPED","IN_TRANSIT","DELIVERED","RETURNED"]) status?: string;
  @IsOptional() address?: Record<string, unknown>;
}
export class UpdateReturnDto {
  @IsOptional() @IsEnum(["REQUESTED","APPROVED","REJECTED","RECEIVED","REFUNDED","CLOSED"]) status?: string;
  @IsOptional() @IsString() adminNote?: string;
}
export class CreateRefundDto {
  @IsOptional() @IsString() returnRequestId?: string;
  @IsNumber() @Min(1) amount!: number;
  @IsOptional() @IsString() reason?: string;
  /** GATEWAY = provider API, MANUAL = bank transfer done in the provider panel. */
  @IsOptional() @IsEnum(["GATEWAY", "MANUAL", "STORE_CREDIT"]) method?: "GATEWAY" | "MANUAL" | "STORE_CREDIT";
  @IsOptional() @IsString() reference?: string;
  /** Legacy field kept so older admin builds do not break; ignored by the new flow. */
  @IsOptional() @IsEnum(["PENDING","APPROVED","PROCESSED","FAILED"]) status?: string;
}
