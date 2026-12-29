import { config } from "zod/v4/core";

// Configure Zod before shared schemas load. Even a caught JIT probe violates Relay's CSP.
config({ jitless: true });
