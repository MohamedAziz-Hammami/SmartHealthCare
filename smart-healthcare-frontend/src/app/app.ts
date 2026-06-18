import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  templateUrl: './app.html',  // or './app.component.html'
  styleUrls: ['./app.css']     // or './app.component.css'
})
export class AppComponent {
  title = 'smart-healthcare';
}