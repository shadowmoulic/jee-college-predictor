import { cutoffMetadata, renderCutoffGuide } from "@/components/seo/CutoffGuidePage";
import { getCutoffGuideParams } from "@/lib/cutoff-guides";

type Props = { params: Promise<{ group: string; program: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return getCutoffGuideParams();
}

export function generateMetadata(props: Props) {
  return cutoffMetadata(props);
}

export default function Page(props: Props) {
  return renderCutoffGuide(props);
}
