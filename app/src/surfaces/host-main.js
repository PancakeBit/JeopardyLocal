import { mount } from 'svelte';
import '../styles/app.css';
import Display from './display/Display.svelte';

mount(Display, { target: document.getElementById('app') });
