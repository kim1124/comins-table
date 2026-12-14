import { useEffect, useRef, useState } from 'react';
import { createApp, h, shallowReactive } from 'vue';
import Playground from './Playground.vue';
import type { FeatureId } from '../src/features/types';
import type { PlaygroundLocale } from '../src/i18n/types';
import './playground.css';

/** React owns the shared docs chrome; Vue alone owns the native Table subtree. */
export default function VueFeatureHost({ featureId, locale }: { featureId: FeatureId; locale: PlaygroundLocale }) {
  const host = useRef<HTMLDivElement>(null);
  const [input] = useState(() => shallowReactive({ featureId, locale }));
  useEffect(() => { input.featureId = featureId; input.locale = locale; }, [featureId, locale, input]);
  useEffect(() => {
    if (!host.current) return;
    const app = createApp({ setup: () => () => h(Playground, { key: input.featureId, featureId: input.featureId, locale: input.locale }) });
    app.mount(host.current);
    return () => app.unmount();
  }, [input]);
  return <div data-framework="vue" data-testid="vue-feature-host" ref={host} />;
}
