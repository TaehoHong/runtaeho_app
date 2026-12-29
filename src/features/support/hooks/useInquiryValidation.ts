import { useRef, useState, type RefObject } from 'react';
import type { LayoutChangeEvent, ScrollView, TextInput } from 'react-native';
import { useAppTranslation } from '~/i18n';
import { validateInquiry, type InquiryValidationError } from '../models/Inquiry';

export function useInquiryValidation(submittingRef: RefObject<boolean>) {
  const t = useAppTranslation();
  const [error, setError] = useState<InquiryValidationError | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const titleRef = useRef<TextInput>(null);
  const contentRef = useRef<TextInput>(null);
  const replyEmailRef = useRef<TextInput>(null);
  const fields = { title: titleRef, content: contentRef, replyEmail: replyEmailRef };
  const fieldTops = useRef({ title: 0, content: 0, replyEmail: 0 });

  function fieldProps(field: InquiryValidationError['field'], setValue: (value: string) => void) {
    return {
      ref: fields[field],
      error: error?.field === field ? t(error.message) : '',
      onLayout: (event: LayoutChangeEvent) => {
        fieldTops.current[field] = event.nativeEvent.layout.y;
      },
      onChangeText: (value: string) => {
        if (submittingRef.current) return;
        setValue(value);
        if (error?.field === field) setError(null);
      },
    };
  }

  function validate(content: string, replyEmail: string, title?: string) {
    const issue = validateInquiry(content, replyEmail, title);
    setError(issue);
    if (!issue) return true;

    fields[issue.field].current?.focus();
    scrollRef.current?.scrollTo({ y: fieldTops.current[issue.field], animated: true });
    return false;
  }

  return { fieldProps, scrollRef, validate };
}
