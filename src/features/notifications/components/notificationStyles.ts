import { StyleSheet } from 'react-native';
import { GREY, PRIMARY, UI } from '~/shared/styles';

export const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: GREY[50] },
  content: {
    paddingHorizontal: UI.margin,
    paddingVertical: UI.gap,
    gap: UI.gap,
  },
  inbox: { paddingTop: UI.gap, paddingHorizontal: UI.margin },
  settingsIcon: {
    width: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  item: {
    minHeight: 108,
    gap: UI.space,
    marginBottom: UI.gap,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    fontSize: UI.title,
    fontWeight: '600',
    color: GREY[900],
    flexShrink: 1,
  },
  detailHeading: { gap: UI.space },
  detailTitle: {
    fontSize: UI.title,
    lineHeight: 20,
    fontWeight: '600',
    color: GREY[900],
  },
  body: { fontSize: UI.body, lineHeight: 22, color: GREY[700] },
  date: { fontSize: UI.label, color: GREY[700] },
  badge: {
    minWidth: 71,
    minHeight: 20,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: UI.radius,
    backgroundColor: PRIMARY[50],
  },
  badgeText: { fontSize: UI.label, fontWeight: '600', color: PRIMARY[950] },
  message: { padding: 24, alignItems: 'center', gap: UI.gap, color: GREY[600] },
  empty: {
    fontSize: UI.body,
    lineHeight: 19,
    textAlign: 'center',
    color: GREY[600],
  },
  note: {
    padding: 20,
    fontSize: UI.label,
    color: GREY[700],
    textAlign: 'center',
  },
  footerNote: { paddingTop: 0 },
  emptyNote: { paddingTop: UI.space },
});
