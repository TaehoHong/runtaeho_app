import { Children, Fragment, type ReactNode, type Ref } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { Card } from '~/shared/components/ui/Card';
import { GREY, UI } from '~/shared/styles';
import { SupportHeader } from './SupportHeader';

interface InquiryFormProps {
  title: string;
  onBack: () => void;
  submitLabel: string;
  onSubmit: () => void;
  submitting: boolean;
  scrollRef?: Ref<ScrollView>;
  children: ReactNode;
  belowCard?: ReactNode;
}

export function InquiryForm({
  title,
  onBack,
  submitLabel,
  onSubmit,
  submitting,
  scrollRef,
  children,
  belowCard,
}: InquiryFormProps) {
  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.container}>
      <SupportHeader title={title} onBack={onBack} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Card style={styles.card}>
            {Children.map(children, (row, index) => (
              <Fragment>
                {index > 0 && <View style={styles.divider} />}
                {row}
              </Fragment>
            ))}
          </Card>
          {belowCard}
        </ScrollView>
        <View style={styles.footer}>
          <ActionButton label={submitLabel} onPress={onSubmit} busy={submitting} spinner />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: GREY[50] },
  content: { paddingHorizontal: UI.margin, paddingTop: 16, paddingBottom: 24 },
  card: { paddingVertical: 0 },
  divider: { height: 1, backgroundColor: GREY[100] },
  footer: { paddingHorizontal: UI.margin, paddingVertical: 12 },
});
