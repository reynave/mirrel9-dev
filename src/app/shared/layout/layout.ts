import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TopNav } from '../top-nav/top-nav';

/** Authenticated CMS shell: one global top navigator above the routed screen. */
@Component({
  selector: 'app-layout',
  imports: [RouterOutlet, TopNav],
  templateUrl: './layout.html',
  styleUrl: './layout.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Layout {}
