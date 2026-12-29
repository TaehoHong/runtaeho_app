import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { GREY, UI } from '~/shared/styles';
import { getTermsOrigin } from '../models/termDocuments';

interface TermsWebContentProps {
  url?: string | undefined;
  isVerifying?: boolean;
  onBackToList?: (() => void) | undefined;
}

export function TermsWebContent({ url, isVerifying = false, onBackToList }: TermsWebContentProps) {
  const t = useAppTranslation();
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const origin = getTermsOrigin(url);
  const fail = () => {
    setIsLoading(false);
    setHasError(true);
  };

  return (
    <View style={styles.webViewContainer}>
      {(isVerifying || (origin && isLoading)) && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={GREY[500]} />
        </View>
      )}
      {origin && url && !hasError ? (
        <WebView
          source={{ uri: url }}
          style={styles.webView}
          onLoadStart={() => setIsLoading(true)}
          onLoadEnd={() => setIsLoading(false)}
          onError={fail}
          onHttpError={() => {
            if (onBackToList) fail();
          }}
          // Match all schemes here so WebView always consults our guard instead of opening them.
          originWhitelist={['*']}
          onShouldStartLoadWithRequest={(request) => {
            if (getTermsOrigin(request.url) === origin) return true;
            if (request.isTopFrame !== false) fail();
            return false;
          }}
          onOpenWindow={() => {}}
          mixedContentMode="never"
          javaScriptEnabled
          domStorageEnabled
        />
      ) : (
        !isVerifying && (
          <View style={styles.errorContainer}>
            <Ionicons
              name="alert-circle-outline"
              size={48}
              color={onBackToList ? GREY[700] : GREY[400]}
            />
            <Text style={styles.errorText}>{t('페이지를 불러올 수 없습니다.')}</Text>
            {onBackToList && (
              <View style={styles.listButton}>
                <ActionButton label={t('약관 목록으로')} onPress={onBackToList} />
              </View>
            )}
          </View>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  webViewContainer: {
    flex: 1,
    position: 'relative',
  },
  webView: {
    flex: 1,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: GREY.WHITE,
    zIndex: 1,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    fontSize: UI.body,
    fontWeight: '500',
    fontFamily: 'Pretendard',
    color: GREY[700],
    marginTop: 16,
  },
  listButton: { marginTop: UI.gap, minWidth: 136 },
});
