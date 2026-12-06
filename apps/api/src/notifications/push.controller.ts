import { Body, Controller, Get, Headers, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { PushService } from "./push.service";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import type { AuthenticatedUser } from "../common/types/authenticated-user";

const subscribeSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
const unsubscribeSchema = z.object({ endpoint: z.string().url().max(1000) });

@Controller("push")
@UseGuards(JwtAuthGuard)
export class PushController {
  constructor(private readonly push: PushService) {}

  @Get("public-key")
  publicKey() {
    return this.push.getPublicKey();
  }

  @Post("subscribe")
  subscribe(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(subscribeSchema)) dto: z.infer<typeof subscribeSchema>,
    @Headers("user-agent") ua?: string,
  ) {
    return this.push.subscribe(user.sub, { endpoint: dto.endpoint, p256dh: dto.keys.p256dh, auth: dto.keys.auth }, ua);
  }

  @Post("unsubscribe")
  unsubscribe(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(unsubscribeSchema)) dto: z.infer<typeof unsubscribeSchema>) {
    return this.push.unsubscribe(user.sub, dto.endpoint);
  }
}
