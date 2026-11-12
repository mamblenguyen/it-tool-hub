import { configNumber, configString, getToolConfig } from "@/core/tool-settings";
import { ImageStudioApp } from "@/modules/image-studio/ImageStudioApp";

export default async function ImageStudioPage() {
  const config = await getToolConfig("image-studio");
  const format = configString(config, "IMAGE_STUDIO_DEFAULT_FORMAT");
  return <ImageStudioApp maxFileMb={configNumber(config, "IMAGE_STUDIO_MAX_FILE_MB")} defaultFormat={format === "png" || format === "webp" ? format : "jpeg"} />;
}
