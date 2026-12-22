import { Composition, registerRoot } from "remotion";
import { Shoelaces } from "./Shoelaces";
import story from "./story.json";

registerRoot(() => (
  <Composition
    id="Shoelaces"
    component={Shoelaces}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={story.seconds * 30}
  />
));
