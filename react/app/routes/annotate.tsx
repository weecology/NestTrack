import type { Route } from "./+types/home";
import { Annotator } from "~/components/annotator/annotator";
import { SequenceProvider } from "~/components/annotator/contexts/useSequence";
import { AnnotationProvider } from "~/components/annotator/contexts/useAnnotations";
import { ViewerProvider } from "~/components/annotator/contexts/useViewer";
import type { ReactNode } from "react";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "NestTrack" },
    { name: "description", content: "Annotate with NestTrack!" },
  ];
}


export default function Annotate(){
  return (
    <AnnotatorProvider>
      <Annotator/>
    </AnnotatorProvider>
  );
}



function AnnotatorProvider({children}: {children: ReactNode}) {
  return (
    <SequenceProvider>
        <AnnotationProvider>
          <ViewerProvider>
            {children}
          </ViewerProvider>
        </AnnotationProvider>
    </SequenceProvider>
  );
}