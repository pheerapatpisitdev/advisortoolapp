import { Composition, registerRoot, useCurrentFrame, useVideoConfig } from "remotion";
import { duration, type Take } from "@/lib/prompt-story/stage/head-stroke";
import { HeadStroke } from "./HeadStroke";

function Shot({take}: {take: Take}) {
  return <HeadStroke t={useCurrentFrame()/useVideoConfig().fps} take={take}/>;
}

function Root() {
  return <>{(["A","B"] as const).map(take=><Composition key={take} id={'Stroke-'+take}
    component={Shot} defaultProps={{take}} width={1080} height={1920} fps={30} durationInFrames={duration*30}/>)}</>;
}

registerRoot(Root);
