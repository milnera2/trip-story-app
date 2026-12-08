import { useEffect, useState } from 'react';
import { Platform, ScrollView, Share, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLeave } from '../leave';
import { Glass } from '../components/Glass';
import { ActionButton, Body, Eyebrow, Heading, IconName, Stat } from '../components/ui';
import { LogEntry, ReplayKind, flushPage, getAnalytics, resetAnalytics, useAnalytics } from '../analytics';
import { fonts, useColors } from '../theme';

const REPLAYS: [ReplayKind, string, IconName][] = [
  ['flyover', 'Map flyover', 'flight'],
  ['recap', 'Trip recap', 'auto-awesome'],
];
const LOG_ICON: Record<LogEntry['type'], IconName> = { open: 'launch', click: 'touch-app', page: 'web', replay: 'play-circle' };
// Recent activity shows this many lines until you ask for the rest.
const LOG_SHORT = 8;

// 5s, 3m 20s, 1h 04m
function duration(ms: number) {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

// Admin panel: what this device's user taps, how long they stay on each page, and how long they watch replays.
export default function AdminPanel() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const leave = useLeave();
  const a = useAnalytics();
  const [confirmReset, setConfirmReset] = useState(false);
  const [allLog, setAllLog] = useState(false);

  // Save the time on the page you came from, then keep the totals current while the panel is open.
  useEffect(() => {
    flushPage();
    const id = setInterval(flushPage, 5000);
    return () => clearInterval(id);
  }, []);

  const pages = Object.entries(a.pages).sort((x, y) => y[1].ms - x[1].ms);
  const clicks = Object.entries(a.clicks).sort((x, y) => y[1] - x[1]);
  const pageMs = pages.reduce((n, [, p]) => n + p.ms, 0);
  const tapCount = clicks.reduce((n, [, k]) => n + k, 0);
  const replayMs = a.replays.flyover.ms + a.replays.recap.ms;
  const maxPage = pages[0]?.[1].ms || 1;
  const maxClick = clicks[0]?.[1] || 1;
  const shown = allLog ? a.log : a.log.slice(0, LOG_SHORT);

  const exportData = () => {
    const text = JSON.stringify({ exportedAt: new Date().toISOString(), ...getAnalytics() }, null, 2);
    if (Platform.OS !== 'web') return void Share.share({ title: 'waystory-analytics.json', message: text }).catch(() => {});
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'waystory-analytics.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const bar = (share: number) => (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: c.track, overflow: 'hidden' }}>
      <View style={{ height: 6, width: `${Math.max(2, Math.round(share * 100))}%`, backgroundColor: c.accent }} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.plain }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 60, paddingHorizontal: 16, gap: 22, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
        <ActionButton label="Back" icon="arrow-back" variant="glass" small onPress={() => leave()} style={{ alignSelf: 'flex-start' }} />
        <View style={{ gap: 4 }}>
          <Heading size={30}>Admin panel</Heading>
          <Body dim style={{ fontSize: 14 }}>Activity on this device since {new Date(a.since).toLocaleString()}.</Body>
        </View>

        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Stat value={a.opens} label="App opens" />
            <Stat value={tapCount} label="Taps" />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Stat value={duration(pageMs)} label="Time in app" />
            <Stat value={duration(replayMs)} label="Replays" />
          </View>
          {a.lastOpen ? <Body dim style={{ fontSize: 13 }}>Last opened {new Date(a.lastOpen).toLocaleString()}. A reload is not a new open; coming back after 30 minutes away is.</Body> : null}
        </View>

        <View style={{ gap: 10 }}>
          <Eyebrow>Trip replays</Eyebrow>
          <Glass pad={16}>
            <View style={{ gap: 14 }}>
              {REPLAYS.map(([kind, label, icon]) => {
                const r = a.replays[kind];
                return (
                  <View key={kind} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <MaterialIcons name={icon} size={24} color={c.link} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 16 }}>{label}</Text>
                      <Body dim style={{ fontSize: 13 }}>
                        {r.count} {r.count === 1 ? 'play' : 'plays'}{r.count ? ` · ${duration(r.ms / r.count)} average` : ''}
                      </Body>
                    </View>
                    <Text style={{ color: c.ink, fontFamily: fonts.title, fontSize: 18 }}>{duration(r.ms)}</Text>
                  </View>
                );
              })}
            </View>
          </Glass>
        </View>

        <View style={{ gap: 10 }}>
          <Eyebrow>Time on each page</Eyebrow>
          <Glass pad={16}>
            <View style={{ gap: 14 }}>
              {pages.length === 0 ? <Body dim>No pages visited yet.</Body> : null}
              {pages.map(([page, p]) => (
                <View key={page} style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                    <Text numberOfLines={1} style={{ flex: 1, color: c.ink, fontFamily: fonts.label, fontSize: 15 }}>{page}</Text>
                    <Body dim style={{ fontSize: 13 }}>{p.visits} {p.visits === 1 ? 'visit' : 'visits'}</Body>
                    <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 15, minWidth: 64, textAlign: 'right' }}>{duration(p.ms)}</Text>
                  </View>
                  {bar(p.ms / maxPage)}
                </View>
              ))}
            </View>
          </Glass>
        </View>

        <View style={{ gap: 10 }}>
          <Eyebrow>Button taps</Eyebrow>
          <Glass pad={16}>
            <View style={{ gap: 14 }}>
              {clicks.length === 0 ? <Body dim>No taps recorded yet.</Body> : null}
              {clicks.slice(0, 40).map(([name, n]) => (
                <View key={name} style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                    <Text numberOfLines={1} style={{ flex: 1, color: c.ink, fontFamily: fonts.label, fontSize: 15 }}>{name}</Text>
                    <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 15 }}>{n}</Text>
                  </View>
                  {bar(n / maxClick)}
                </View>
              ))}
              {clicks.length > 40 ? <Body dim style={{ fontSize: 13 }}>{clicks.length - 40} more in the export.</Body> : null}
            </View>
          </Glass>
        </View>

        <View style={{ gap: 10 }}>
          <Eyebrow>Recent activity</Eyebrow>
          <Glass pad={8}>
            {a.log.length === 0 ? <Body dim style={{ padding: 8 }}>Nothing yet.</Body> : null}
            {shown.map((e, i) => (
              <View key={`${e.t}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: i < shown.length - 1 ? 1 : 0, borderColor: c.glassEdge }}>
                <MaterialIcons name={LOG_ICON[e.type]} size={18} color={c.onSheetVariant} />
                <Text numberOfLines={1} style={{ flex: 1, color: c.ink, fontFamily: fonts.body, fontSize: 14 }}>
                  {e.type === 'open' ? e.name : e.type === 'click' ? `Tapped "${e.name}"` : e.type === 'page' ? `${duration(e.ms ?? 0)} on ${e.name}` : `Watched ${e.name} for ${duration(e.ms ?? 0)}`}
                </Text>
                <Body dim style={{ fontSize: 12 }}>{new Date(e.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</Body>
              </View>
            ))}
          </Glass>
          {a.log.length > LOG_SHORT ? (
            <ActionButton
              label={allLog ? 'Show less' : `Show more (${a.log.length - LOG_SHORT})`}
              icon={allLog ? 'expand-less' : 'expand-more'}
              small
              variant="glass"
              onPress={() => setAllLog(!allLog)}
              style={{ alignSelf: 'flex-start' }}
            />
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <ActionButton label="Export data" icon="file-download" small onPress={exportData} />
          {confirmReset ? (
            <>
              <ActionButton label="Keep" small variant="glass" onPress={() => setConfirmReset(false)} />
              <ActionButton label="Clear all data" icon="delete-forever" small variant="stop" onPress={() => { resetAnalytics(); setConfirmReset(false); }} />
            </>
          ) : (
            <ActionButton label="Reset" icon="restart-alt" small variant="glass" onPress={() => setConfirmReset(true)} />
          )}
        </View>
      </ScrollView>
    </View>
  );
}
