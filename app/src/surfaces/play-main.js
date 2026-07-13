import { mount } from 'svelte';
import '../styles/app.css';
import Play from './play/Play.svelte';

mount(Play, { target: document.getElementById('app') });
