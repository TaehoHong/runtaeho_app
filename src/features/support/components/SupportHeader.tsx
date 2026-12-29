import { useAppTranslation } from '~/i18n';
import { ScreenHeader } from '~/shared/components/ui/ScreenHeader';

export function SupportHeader({ title, onBack }: { title: string; onBack?: () => void }) {
  const t = useAppTranslation();
  return (
    <ScreenHeader
      title={title}
      onBack={onBack}
      backLabel={t('뒤로 가기')}
      titleProps={{ accessibilityRole: 'header' }}
    />
  );
}
