import { type RouteConfig, route, index } from "@react-router/dev/routes";

export default [
    index("routes/home.tsx"),

    route("annotate", "./routes/annotate.tsx"),

] satisfies RouteConfig;
