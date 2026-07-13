import { mount } from 'svelte';
import '../styles/app.css';
import Control from './control/Control.svelte';

mount(Control, { target: document.getElementById('app') });
