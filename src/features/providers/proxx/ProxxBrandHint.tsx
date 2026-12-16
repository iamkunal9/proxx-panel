import { useTranslation } from 'react-i18next';
import { PROXX_BRAND_ROUTES, isProxxBrand } from './brands';
import styles from './ProxxProviderForm.module.scss';

/** Under a proxx brand's panel title: the client route it serves and what it is for. */
export function ProxxBrandHint({ brand }: { brand: string }) {
  const { t } = useTranslation();
  if (!isProxxBrand(brand)) return null;
  return (
    <p className={`${styles.routeLine} ${styles.panelHint}`}>
      <span className={styles.routeChip}>{PROXX_BRAND_ROUTES[brand]}</span>
      <span>{t(`proxx.passthrough.brand_hint.${brand}`)}</span>
    </p>
  );
}
