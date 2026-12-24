// What buttons and pictures in a text do. Their HTML comes from lib/markdownHtml.ts, and works as plain links without this.
import type { LocaleMessages } from '@/lib/i18n/messages';

const COPIED_FOR = 2000;

function copyCode(button: HTMLElement, { copyToClipboard, copied }: LocaleMessages['common']) {
    const say = (text: string) => {
        button.setAttribute('aria-label', text);
        button.title = text;
    };
    const code = button.closest('.code')!.querySelector('code')!;
    const confirm = () => {
        button.setAttribute('data-copied', '');
        say(copied);
        setTimeout(() => {
            button.removeAttribute('data-copied');
            say(copyToClipboard);
        }, COPIED_FOR);
    };
    // Browsers only offer the clipboard to sites with https. Selected code can at least be copied with the keyboard.
    const select = () => {
        getSelection()!.selectAllChildren(code);
        if (document.execCommand('copy')) confirm();
    };

    if (navigator.clipboard) navigator.clipboard.writeText(code.textContent!.replace(/\n$/, '')).then(confirm, select);
    else select();
}

function playVideo(start: HTMLElement) {
    const player = document.createElement('iframe');
    player.src = start.dataset.player!;
    player.title = start.getAttribute('aria-label')!;
    player.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    player.allowFullscreen = true;
    // YouTube wants to know which website shows its video
    player.referrerPolicy = 'strict-origin-when-cross-origin';
    start.replaceWith(player);
    player.focus();
}

/** Shows a picture over the page: first all of it, and after one more click in its full size. */
function enlarge(link: HTMLAnchorElement, closeLabel: string) {
    const dialog = document.createElement('dialog');
    dialog.className = 'enlarged';
    const picture = document.createElement('img');
    const { alt, className } = link.querySelector('img')!;
    Object.assign(picture, { alt, className, src: link.href });
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', closeLabel);
    dialog.setAttribute('aria-label', alt || link.title);
    dialog.append(picture, button);

    picture.addEventListener('load', () => dialog.toggleAttribute('data-larger', picture.naturalWidth > picture.width || picture.matches('[src$=".svg"]')));
    dialog.addEventListener('click', ({ target, offsetX, offsetY }) => {
        if (target !== picture || !dialog.hasAttribute('data-larger')) return dialog.close();
        const [x, y] = [offsetX / picture.width, offsetY / picture.height];
        dialog.toggleAttribute('data-full');
        // The place that was clicked comes to the middle
        dialog.scrollTo(x * picture.width - dialog.clientWidth / 2, y * picture.height - dialog.clientHeight / 2);
    });

    // Going back closes the picture and stays on the page, as people expect from their phones
    let wentBack = false;
    const goBack = () => {
        wentBack = true;
        dialog.close();
    };
    dialog.addEventListener('close', () => {
        dialog.remove();
        window.removeEventListener('popstate', goBack);
        if (!wentBack) window.history.back();
    });
    window.history.pushState(null, '');
    window.addEventListener('popstate', goBack);

    document.body.append(dialog);
    dialog.showModal();
}

/** Answers a click in a text. Returns whether there was something to do. */
export function act(target: Element, { common, markdown }: LocaleMessages): boolean {
    const element = target.closest<HTMLElement>('.code-copy, .video-start, .enlarge');
    if (!element) return false;

    if (element.matches('.code-copy')) copyCode(element, common);
    else if (element.matches('.video-start')) playVideo(element);
    else enlarge(element as HTMLAnchorElement, markdown.close);
    return true;
}
