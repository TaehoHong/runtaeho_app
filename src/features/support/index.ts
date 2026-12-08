/**
 * Support Feature Module
 * 고객 지원 관련 기능 (고객센터, FAQ, 공지사항 등)
 */

// Screens
export {
  CustomerServiceScreen,
  CustomerServiceScreen as CustomerServiceView,
} from './screens/CustomerServiceScreen';
export { FAQScreen, FAQScreen as FAQView } from './screens/FAQScreen';
export { InquiryScreen, InquiryScreen as InquiryView } from './screens/InquiryScreen';
export {
  ErrorInquiryScreen,
  ErrorInquiryScreen as ErrorInquiryView,
} from './screens/ErrorInquiryScreen';
export { InquiryDoneScreen, InquiryDoneScreen as DoneView } from './screens/InquiryDoneScreen';
export { ErrorPopup } from './components/ErrorPopup';
