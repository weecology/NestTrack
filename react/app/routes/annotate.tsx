import type { Route } from "./+types/home";
import { Sequence } from "../annotator/sequence";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "NestTrack" },
    { name: "description", content: "Annotate with NestTrack!" },
  ];
}

export default function Home() {
  return (
    <Sequence />
  
  );
}
