import { useLocalSearchParams } from 'expo-router';
import { AssistantExperience } from '../src/assistant-view';

export default function AssistantModalScreen() {
  const { productId, shopName, shopId, prompt } = useLocalSearchParams<{ productId?: string; shopName?: string; shopId?: string; prompt?: string }>();
  return <AssistantExperience productId={productId} shopName={shopName} shopId={shopId} prompt={prompt} />;
}
