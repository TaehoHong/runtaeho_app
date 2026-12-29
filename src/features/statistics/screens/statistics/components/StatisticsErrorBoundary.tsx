import { useAppTranslation } from '~/i18n';
/**
 * Statistics Error Boundary
 * 통계 기능 전용 에러 바운더리
 */

import React, { Component, type ReactNode } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { GREY, UI } from '~/shared/styles';

interface StatisticsErrorFallbackProps {
  error: Error | undefined;
  onRetry?: () => void;
}

const StatisticsErrorFallback: React.FC<StatisticsErrorFallbackProps> = ({ error, onRetry }) => {
  const t = useAppTranslation();
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('통계를 불러올 수 없습니다')}</Text>
      <Text style={styles.message}>{error?.message || t('잠시 후 다시 시도해주세요')}</Text>
      {onRetry && <ActionButton label={t('다시 시도')} onPress={onRetry} />}
    </View>
  );
};

interface ErrorBoundaryProps {
  children: ReactNode;
  onRetry?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class StatisticsErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('[StatisticsErrorBoundary] Error caught:', error, errorInfo);
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, error: null });
    this.props.onRetry?.();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <StatisticsErrorFallback error={this.state.error || undefined} onRetry={this.handleRetry} />
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    minHeight: 200,
  },
  title: {
    fontSize: UI.title,
    fontWeight: '600',
    color: GREY[900],
    marginBottom: 8,
    textAlign: 'center',
  },
  message: {
    fontSize: UI.body,
    color: GREY[500],
    textAlign: 'center',
    marginBottom: 16,
  },
});
