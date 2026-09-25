import type { Route } from "./+types/home";
import { Welcome } from "../components/welcome/welcome";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "NestTrack" },
    { name: "description", content: "Welcome to NestTrack!" },
  ];
}

export default function Home() {
  return <Welcome />;
}
