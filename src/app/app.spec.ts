import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should link to the GitHub repository', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const githubBadge = compiled.querySelector<HTMLAnchorElement>('.github-badge');
    expect(githubBadge?.textContent).toContain('Fork on GitHub');
    expect(githubBadge?.href).toBe('https://github.com/wurmmatthias/codex-office');
  });
});
