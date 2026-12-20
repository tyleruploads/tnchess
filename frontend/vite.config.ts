import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  root: resolve(import.meta.dirname),
  base: "/",
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        rooms: resolve(import.meta.dirname, "rooms.html"),
        settings: resolve(import.meta.dirname, "settings.html"),
        bot: resolve(import.meta.dirname, "play/bot.html"),
        room: resolve(import.meta.dirname, "play/room.html"),
        local: resolve(import.meta.dirname, "play/local.html"),
      },
    },
  },
});
