import { Navigate } from 'react-router-dom';
import { readProvidersWorkbenchUiState, writeProvidersWorkbenchUiState } from '../uiState';

/** The old decision & embedding models route: open AI providers with the Embeddings brand. */
export function ProxxEmbeddingsRedirect() {
  const state = readProvidersWorkbenchUiState();
  if (state.activeBrand !== 'proxxEmbeddings') {
    writeProvidersWorkbenchUiState({ ...state, activeBrand: 'proxxEmbeddings' });
  }
  return <Navigate to="/ai-providers" replace />;
}
