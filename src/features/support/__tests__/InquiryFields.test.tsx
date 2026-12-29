import { fireEvent, screen } from '@testing-library/react-native';
import { ScrollView, TextInput } from 'react-native';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { ErrorInquiryScreen } from '../screens/ErrorInquiryScreen';
import { InquiryScreen } from '../screens/InquiryScreen';

it('returns from the email field to the first invalid input, including a repeated submit', () => {
  renderWithProviders(<InquiryScreen />);
  const submit = screen.getByRole('button', { name: '문의 보내기' });
  const scroll = screen.UNSAFE_getByType(ScrollView).instance;
  const [title, content] = screen.UNSAFE_getAllByType(TextInput);
  const focusTitle = (title!.instance.focus = jest.fn());
  const focusContent = (content!.instance.focus = jest.fn());
  fireEvent.changeText(screen.getByLabelText('답변 받을 이메일'), 'runner@example.com');
  fireEvent.press(submit);
  fireEvent.press(submit);
  expect(focusTitle).toHaveBeenCalledTimes(2);
  expect(scroll.scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: true });

  fireEvent.changeText(screen.getByLabelText('제목'), '기록 문의');
  fireEvent(screen.getByLabelText('문의 내용'), 'layout', { nativeEvent: { layout: { y: 92 } } });
  fireEvent.press(submit);
  expect(focusContent).toHaveBeenCalledTimes(1);
  expect(scroll.scrollTo).toHaveBeenLastCalledWith({ y: 92, animated: true });
});

it('associates each error with its input and clears the corrected field', () => {
  renderWithProviders(<InquiryScreen />);
  const submit = screen.getByRole('button', { name: '문의 보내기' });
  const title = screen.getByLabelText('제목');
  const content = screen.getByLabelText('문의 내용');
  const email = screen.getByLabelText('답변 받을 이메일');

  fireEvent.press(submit);
  expect(title).toHaveProp('accessibilityHint', '제목을 입력해주세요.');
  fireEvent.changeText(email, 'name');
  expect(screen.getByRole('alert')).toHaveTextContent('제목을 입력해주세요.');
  fireEvent.changeText(title, '기록 문의');
  expect(screen.queryByRole('alert')).toBeNull();

  fireEvent.press(submit);
  expect(content).toHaveProp('accessibilityHint', '문의 내용을 입력해주세요.');
  fireEvent.changeText(content, '어제 기록을 확인하고 싶어요.');
  fireEvent.press(submit);
  expect(email).toHaveProp('accessibilityHint', '답변 받을 이메일을 확인해주세요.');
  fireEvent.changeText(email, 'test@example.com');
  expect(screen.queryByRole('alert')).toBeNull();
});

it('focuses the invalid error-inquiry field and clears its inline alert only when edited', () => {
  renderWithProviders(<ErrorInquiryScreen />);
  const submit = screen.getByRole('button', { name: '오류 문의 보내기' });
  const content = screen.getByLabelText('어떤 문제가 있었나요?');
  const email = screen.getByLabelText('답변 받을 이메일');
  const scroll = screen.UNSAFE_getByType(ScrollView).instance;
  const emailInput = screen.UNSAFE_getAllByType(TextInput)[1]!;
  const focusEmail = (emailInput.instance.focus = jest.fn());

  fireEvent.press(submit);
  expect(content).toHaveProp('accessibilityHint', '문의 내용을 입력해주세요.');
  fireEvent.changeText(email, 'runner@');
  expect(screen.getByRole('alert')).toHaveTextContent('문의 내용을 입력해주세요.');
  fireEvent.changeText(content, '운동 기록이 보이지 않아요.');
  expect(screen.queryByRole('alert')).toBeNull();

  fireEvent(email, 'layout', { nativeEvent: { layout: { y: 184 } } });
  fireEvent.press(submit);
  expect(focusEmail).toHaveBeenCalledTimes(1);
  expect(scroll.scrollTo).toHaveBeenLastCalledWith({ y: 184, animated: true });
  expect(email).toHaveProp('accessibilityHint', '답변 받을 이메일을 확인해주세요.');
  fireEvent.changeText(email, 'runner@example.com');
  expect(screen.queryByRole('alert')).toBeNull();
});
