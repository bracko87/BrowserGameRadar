import worker from "./worker";

export default {
  fetch(request, env) {
    return worker.fetch(request, { DB: env.DB, PUBLIC_PREVIEW: "disabled" });
  },
} satisfies ExportedHandler<Env>;
