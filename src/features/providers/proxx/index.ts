/**
 * proxx: decision-model (TypeSafe Jev, OpenAI Decisions) and embeddings brands on the AI providers
 * page. Upstream files import from here only; each hook is listed in docs/proxx.md.
 */

export {
  PROXX_PROVIDER_BRANDS,
  PROXX_PROVIDER_DESCRIPTORS,
  PROXX_PROVIDER_LOGOS,
  isProxxBrand,
  providerBrandNameKey,
} from './brands';
export type { ProxxProviderBrand, ProxxProviderDraft, ProxxResourceSelector } from './brands';
export { getProxxSingletonResource } from './adapters';
export { useProxxWorkbench } from './useProxxWorkbench';
export { ProxxProviderForm } from './ProxxProviderForm';
export { ProxxResourceDetail } from './ProxxResourceDetail';
export { ProxxResourceTable } from './ProxxResourceTable';
export { ProxxBrandHint } from './ProxxBrandHint';
export { ProxxEmbeddingsRedirect } from './ProxxEmbeddingsRedirect';
