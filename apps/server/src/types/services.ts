import type { IncomingHttpHeaders } from "node:http";
import type { IntegrationConfig } from "../config/env.js";
import type { Database } from "../lib/database.js";
import type { MediaStore } from "../lib/storage.js";

export interface AuthTransport {
  handle(request: Request): Promise<Response>;
  sessionUserId(headers: IncomingHttpHeaders): Promise<string | undefined>;
}

export interface Services {
  database: Database;
  config: IntegrationConfig;
  storage: MediaStore;
  auth: AuthTransport;
  now: () => Date;
}
