import { HttpService } from "@nestjs/axios";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { firstValueFrom } from "rxjs";

@Injectable()
export class AiBackendService {
  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  private internalHeaders(): Record<string, string> {
    const s = this.config.get<string>("internalApiSecret") ?? "";
    return s ? { "x-internal-secret": s } : {};
  }

  async invoke(payload: {
    user_id: string;
    thread_id: string;
    text: string;
    channel: string;
    run_id: string;
  }): Promise<{ run_id: string }> {
    const base = this.config.getOrThrow<string>("backendOrigin");
    const { data } = await firstValueFrom(
      this.http.post<{ run_id: string }>(`${base}/internal/invoke`, payload, {
        headers: this.internalHeaders(),
      }),
    );
    return data;
  }

  async resume(payload: {
    user_id: string;
    thread_id: string;
    channel: string;
    run_id: string;
    resume: unknown;
  }): Promise<{ run_id: string }> {
    const base = this.config.getOrThrow<string>("backendOrigin");
    const { data } = await firstValueFrom(
      this.http.post<{ run_id: string }>(`${base}/internal/resume`, payload, {
        headers: this.internalHeaders(),
      }),
    );
    return data;
  }

  async sealCalendarToken(plain: string): Promise<string> {
    const base = this.config.getOrThrow<string>("backendOrigin");
    const { data } = await firstValueFrom(
      this.http.post<{ sealed: string }>(
        `${base}/internal/crypto/seal-calendar-token`,
        { plaintext: plain },
        { headers: this.internalHeaders() },
      ),
    );
    return data.sealed;
  }
}
