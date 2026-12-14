import { createApp } from 'vue';
import 'comins-table/styles.css';
import App from './App.vue';

const root = document.querySelector('#app');
if (!root) throw new Error('Vue consumer mount target is missing');
createApp(App).mount(root);
