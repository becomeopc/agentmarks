import { bindings, defineConfig, defineWorker, exports, triggers } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

const worker = defineWorker({
  name: "agentmarks",
  compatibilityDate: "2026-10-23",
  compatibilityFlags: ["nodejs_compat"],
  entrypoint,
  assets: {
    htmlHandling: "auto-trailing-slash",
    notFoundHandling: "none",
    runWorkerFirst: true,
  },
  exports: {
    PairingRegistry: exports.durableObject({ storage: "sqlite" }),
    DeviceSession: exports.durableObject({ storage: "sqlite" }),
  },
  env: {
    ASSETS: bindings.assets(),
    PAIRING_REGISTRY: bindings.durableObject({
      worker: "agentmarks",
      exportName: "PairingRegistry",
    }),
    DEVICE_SESSION: bindings.durableObject({
      worker: "agentmarks",
      exportName: "DeviceSession",
    }),
  },
  triggers: [
    triggers.fetch({ pattern: "becomeopc.com/agentmarks", zone: "becomeopc.com" }),
    triggers.fetch({ pattern: "becomeopc.com/agentmarks/*", zone: "becomeopc.com" }),
    triggers.fetch({
      pattern: "becomeopc.com/.well-known/oauth-protected-resource/agentmarks*",
      zone: "becomeopc.com",
    }),
    triggers.fetch({
      pattern: "becomeopc.com/.well-known/oauth-authorization-server/agentmarks*",
      zone: "becomeopc.com",
    }),
  ],
});

export default defineConfig({ worker });
