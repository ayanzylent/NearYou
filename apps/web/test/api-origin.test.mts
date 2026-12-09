import assert from "node:assert/strict";
import test from "node:test";
import { apiOrigin, apiUrl, parseApiOrigin, wsUrl } from "../src/lib/api-origin.ts";

test("parseApiOrigin defaults to localhost:3001 and rejects non-origin URLs", () => {
  assert.equal(apiOrigin, "http://localhost:3001");
  assert.equal(parseApiOrigin("https://api.example.com"), "https://api.example.com");
  assert.equal(parseApiOrigin(" https://api.example.com/ "), "https://api.example.com");
  assert.throws(() => parseApiOrigin("https://api.example.com/v1"));
  assert.throws(() => parseApiOrigin("https://api.example.com?x=1"));
  assert.throws(() => parseApiOrigin("ftp://api.example.com"));
});

test("apiUrl and wsUrl build direct HTTP and WebSocket endpoints", () => {
  assert.equal(
    apiUrl("/api/v1/account", "https://api.example.com"),
    "https://api.example.com/api/v1/account",
  );
  assert.equal(
    apiUrl("api/v1/account", "https://api.example.com"),
    "https://api.example.com/api/v1/account",
  );
  assert.equal(
    wsUrl("/api/v1/chat/events", "https://api.example.com"),
    "wss://api.example.com/api/v1/chat/events",
  );
  assert.equal(
    wsUrl("/api/v1/chat/events", "http://localhost:3001"),
    "ws://localhost:3001/api/v1/chat/events",
  );
});
