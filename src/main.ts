import './ui/fonts';
import './ui/theme.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { keepDisplaySaved } from './ui/display.svelte';
import { startTheme } from './ui/theme/theme.svelte';
import { preloadTileImages } from './ui/table/tile-images';

const target = document.getElementById('app');
if (!target) throw new Error('#app が見つからない');

preloadTileImages();
startTheme();
keepDisplaySaved();

export default mount(App, { target });
