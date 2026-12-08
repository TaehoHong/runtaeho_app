import { StyleSheet } from 'react-native';
import { GREY, PRIMARY } from '~/shared/styles';

export const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: GREY[50] },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: GREY.WHITE,
  },
  headerTitle: { fontSize: 16, fontWeight: '500', color: GREY[900] },
  icon: { width: 44, minHeight: 44, justifyContent: 'center' },
  content: { padding: 20, gap: 20 },
  item: {
    padding: 20,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: GREY[100],
    backgroundColor: GREY.WHITE,
  },
  unread: { backgroundColor: PRIMARY[50] },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { fontSize: 16, fontWeight: '600', color: GREY[900], flexShrink: 1 },
  body: { fontSize: 14, lineHeight: 22, color: GREY[700] },
  date: { fontSize: 12, color: GREY[700] },
  badge: { fontSize: 12, color: GREY[700] },
  message: { padding: 24, alignItems: 'center', gap: 16, color: GREY[600] },
  button: { padding: 16, backgroundColor: PRIMARY[50], borderRadius: 8, alignItems: 'center' },
  note: { padding: 20, fontSize: 12, color: GREY[700], textAlign: 'center' },
});
