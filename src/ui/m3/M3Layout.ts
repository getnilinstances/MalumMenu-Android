/**
 * Material 3 Expressive layout + components for Ethereal (host-only edition).
 * Built on the existing frida-java-menu GenericLayout/Composer lifecycle using
 * native Android views (no Compose / no native dependencies).
 */
import Java from "frida-java-bridge";
import {
    Api,
    Button,
    CENTER,
    COMPLEX_UNIT_DIP,
    Dialog,
    DialogCallback,
    GONE,
    GenericConfig,
    GenericLayout,
    HORIZONTAL,
    Layout,
    MATCH_PARENT,
    RadioGroup,
    SeekBar,
    SeekBarCallback,
    Spinner,
    Switch,
    SwitchCallback,
    TextView,
    ThisCallback,
    ThisWithIndexCallback,
    VERTICAL,
    VISIBLE,
    View,
    WRAP_CONTENT,
    activityInstance,
    app,
    config,
    instance,
    parseColor,
    sharedPreferences
} from "frida-java-menu";

import { I18n } from "../../i18n/I18n";
import { Logger } from "../../logger/Logger";
import { JavaUtils } from "../../utils/JavaUtils";

import { M3, withAlpha } from "./Theme";
import { MATERIAL_ICONS_BASE64, MATERIAL_ICON_CODEPOINTS } from "./icons";

type JClass = ReturnType<typeof Java.use>;

let rawViewClass: JClass | undefined;
let frameParamsClass: JClass | undefined;
let colorStateListClass: JClass | undefined;
let typefaceClass: JClass | undefined;
let overshootClass: JClass | undefined;
let decelerateClass: JClass | undefined;

function rawView(): JClass {
    if (!rawViewClass) rawViewClass = Java.use("android.view.View");
    return rawViewClass;
}
function frameParamsClassRef(): JClass {
    if (!frameParamsClass) frameParamsClass = Java.use("android.widget.FrameLayout$LayoutParams");
    return frameParamsClass;
}
function colorStateList(color: string | number): Java.Wrapper {
    if (!colorStateListClass) colorStateListClass = Java.use("android.content.res.ColorStateList");
    return (colorStateListClass as unknown as { valueOf(value: number): Java.Wrapper }).valueOf(parseColor(color));
}
function typeface(): JClass {
    if (!typefaceClass) typefaceClass = Java.use("android.graphics.Typeface");
    return typefaceClass;
}
function overshoot(tension = 1.25): Java.Wrapper {
    if (!overshootClass) overshootClass = Java.use("android.view.animation.OvershootInterpolator");
    return overshootClass.$new(tension);
}
function decelerate(factor = 2.0): Java.Wrapper {
    if (!decelerateClass) decelerateClass = Java.use("android.view.animation.DecelerateInterpolator");
    return decelerateClass.$new(factor);
}

function px(value: number): number {
    return Math.round(Api.TypedValue.applyDimension(COMPLEX_UNIT_DIP, value, app.context.getResources().getDisplayMetrics()));
}

function makeView(): View {
    return new View(rawView().$new(app.context));
}

function frameParams(width: number, height: number, margins?: [number, number, number, number]): Java.Wrapper {
    const params = frameParamsClassRef().$new(width, height);
    if (margins) params.setMargins(margins[0], margins[1], margins[2], margins[3]);
    return params;
}

function linearParams(width: number, height: number, weight = 0, margins?: [number, number, number, number]): Java.Wrapper {
    const params = Layout.LinearLayoutParams(width, height);
    if (weight > 0) params.weight.value = weight;
    if (margins) params.setMargins(margins[0], margins[1], margins[2], margins[3]);
    return params;
}

function rounded(color: string | number, radiusDp: number, strokeColor?: string | number, strokeDp = 0): Java.Wrapper {
    const drawable = Api.GradientDrawable.$new();
    drawable.setColor(parseColor(color));
    drawable.setCornerRadius(px(radiusDp));
    if (strokeColor !== undefined && strokeDp > 0) {
        drawable.setStroke(Math.max(1, px(strokeDp)), parseColor(strokeColor));
    }
    return drawable;
}

function circle(color: string | number): Java.Wrapper {
    const drawable = Api.GradientDrawable.$new();
    drawable.setShape(1);
    drawable.setColor(parseColor(color));
    return drawable;
}

function makeText(text: string, sizeSp: number, color: string, options: { bold?: boolean; gravity?: number; spacing?: number } = {}): TextView {
    const tv = new TextView(text);
    tv.textSize = sizeSp;
    tv.textColor = color;
    tv.padding = [0, 0, 0, 0];
    tv.instance.setIncludeFontPadding(false);
    if (options.bold) tv.instance.setTypeface(typeface().DEFAULT_BOLD.value);
    if (options.gravity !== undefined) tv.gravity = options.gravity;
    if (options.spacing !== undefined) tv.instance.setLetterSpacing(options.spacing);
    return tv;
}

let iconTypeface: Java.Wrapper | undefined;

function materialTypeface(): Java.Wrapper | undefined {
    if (iconTypeface) return iconTypeface;
    try {
        const File = Java.use("java.io.File");
        const FileOutputStream = Java.use("java.io.FileOutputStream");
        const bytes = Api.Base64.decode(Api.JavaString.$new(MATERIAL_ICONS_BASE64), 0);
        const file = File.$new(app.context.getFilesDir(), "ethereal_material_icons.ttf");
        const out = FileOutputStream.$new(file);
        out.write(bytes);
        out.close();
        const Typeface = Java.use("android.graphics.Typeface");
        iconTypeface = Typeface.createFromFile(file) as Java.Wrapper;
        return iconTypeface;
    } catch (error) {
        Logger.warn(`[M3Layout] Failed to load Material Icons font: ${error instanceof Error ? error.message : String(error)}`);
        return undefined;
    }
}

function makeIcon(iconName: string, sizeSp: number, color: string, gravity: number = CENTER): TextView {
    const codepoint = MATERIAL_ICON_CODEPOINTS[iconName] ?? MATERIAL_ICON_CODEPOINTS["star"];
    const tv = new TextView(codepoint);
    tv.textSize = sizeSp;
    tv.textColor = color;
    tv.padding = [0, 0, 0, 0];
    tv.gravity = gravity;
    tv.instance.setIncludeFontPadding(false);
    const tf = materialTypeface();
    if (tf) tv.instance.setTypeface(tf);
    return tv;
}

export interface M3Toggle {
    view: View;
    isChecked(): boolean;
}

/** Small Material 3 Expressive widget surface bound to a card. */
export class M3Card {
    constructor(
        private readonly layout: M3Layout,
        private readonly container: Layout
    ) {}

    toggle(label: string, callback: (checked: boolean) => void, supporting?: string, initial = false): M3Toggle {
        return this.layout.createSwitch(this.container, label, supporting, callback, initial);
    }

    button(label: string, callback: () => void, options: { style?: "filled" | "tonal" | "outlined"; longCallback?: () => void } = {}): View {
        return this.layout.createButton(this.container, label, callback, options.style ?? "tonal", options.longCallback);
    }

    slider(label: string, min: number, max: number, initial: number, callback: (value: number) => void): View {
        return this.layout.createSlider(this.container, label, min, max, initial, callback);
    }

    choice(label: string, options: string[], selectedIndex: number, callback: (index: number) => void): View {
        return this.layout.createChips(this.container, label, options, selectedIndex, callback);
    }

    note(text: string): TextView {
        return this.layout.createNote(this.container, text);
    }
}

/** One navigation destination page (scrollable column of M3 cards). */
export class M3Tab {
    readonly scroll: Layout;

    constructor(
        readonly layout: M3Layout,
        readonly index: number,
        readonly id: string,
        readonly title: string,
        readonly glyph: string
    ) {
        this.scroll = new Layout(Api.ScrollView);
        this.scroll.instance.setVerticalScrollBarEnabled(false);
        this.scroll.visibility = GONE;

        const column = new Layout(Api.LinearLayout);
        column.orientation = VERTICAL;
        column.padding = [0, 0, px(4), px(16)];
        this.scroll.instance.addView(column.instance, frameParams(MATCH_PARENT, WRAP_CONTENT));
        this.column = column;
    }

    private readonly column: Layout;

    /** Adds a Material 3 card with title and a builder for its contents. */
    card(title: string, build: (card: M3Card) => void): void {
        this.layout.createCard(this, this.column, title, build);
    }
}

export class M3Layout extends GenericLayout {
    declare title: TextView;
    declare subtitle: TextView;
    declare params: Java.Wrapper;
    declare me: Layout;
    declare proxy: Layout;
    declare layout: Layout;
    declare titleLayout: Layout;
    declare buttonLayout: Layout;
    declare hide: TextView;
    declare close: TextView;

    private tabs: M3Tab[] = [];
    private activeTab = 0;

    private menuW = 700;
    private menuH = 480;
    private meBackground!: Java.Wrapper;
    private languageChip!: TextView;
    private exitButton!: TextView;
    private rail!: Layout;
    private contentFrame!: Layout;
    private railItems: Array<{ item: Layout; indicator: Layout; indicatorBg: Java.Wrapper; glyph: TextView; label: TextView }> = [];
    private errorsLogged = new Set<string>();

    constructor(cfg: GenericConfig) {
        super(cfg);

        this.title = new TextView();
        this.title.visibility = GONE;
        this.subtitle = new TextView();
        this.subtitle.visibility = GONE;
        this.subtitle.textColor = M3.color.onSurfaceVariant;
        this.subtitle.textSize = 10;
    }

    initializeParams(): void {
        super.initializeParams();
        this.params.gravity.value = 51;
        this.params.x.value = config.menu.x;
        this.params.y.value = config.menu.y;
    }

    initializeLayout(): void {
        const metrics = app.context.getResources().getDisplayMetrics();
        const density = metrics.density.value as number;
        const widthDp = (metrics.widthPixels.value as number) / density;
        const heightDp = (metrics.heightPixels.value as number) / density;

        this.menuW = Math.min(700, Math.max(320, Math.floor(widthDp - 16)));
        this.menuH = Math.min(480, Math.max(260, Math.floor(heightDp - 16)));

        this.meBackground = rounded(M3.color.surface, M3.shape.huge);
        this.me = new Layout(Api.LinearLayout);
        this.me.orientation = VERTICAL;
        this.me.visibility = GONE;
        this.me.padding = [px(12), px(10), px(12), px(12)];
        this.me.instance.setBackground(this.meBackground);
        this.me.layoutParams = Layout.LinearLayoutParams(px(this.menuW), px(this.menuH));
    }

    initializeProxy(): void {
        this.proxy = new Layout(Api.ScrollView);
    }

    initializeMainLayout(): void {
        this.layout = new Layout(Api.FrameLayout);
    }

    initializeButtons(): void {
        this.titleLayout = new Layout(Api.FrameLayout);
        this.buttonLayout = new Layout(Api.FrameLayout);
        this.hide = makeText("", 12, M3.color.onSurfaceVariant);
        this.close = makeText("", 12, M3.color.onSurfaceVariant);
    }

    initializeIcon(): void {}

    ensureInitialized(): void {
        this.initializeParams();
        this.initializeLayout();
        this.initializeProxy();
        this.initializeMainLayout();
        this.initializeButtons();
        this.buildSkeleton();
    }

    handleAdd(): void {}

    handleRemove(): void {
        try {
            this.me.instance.removeAllViews();
        } catch {
            // already detached
        }
    }

    // Legacy GenericLayout widget methods (kept functional for API completeness)
    button(text: string, callback?: ThisCallback<Button>, longCallback?: ThisCallback<Button>): Button {
        const btn = new Button(text);
        btn.allCaps = false;
        btn.instance.setTextSize(14);
        btn.textColor = M3.color.onSecondaryContainer;
        btn.background = rounded(M3.color.secondaryContainer, M3.shape.large);
        btn.padding = [px(16), px(12), px(16), px(12)];
        if (callback) btn.onClickListener = () => callback.call(btn);
        if (longCallback) btn.onLongClickListener = () => longCallback.call(btn);
        return btn;
    }

    async dialog(
        title: string,
        message: string,
        positiveCallback?: DialogCallback,
        negativeCallback?: DialogCallback,
        view?: Java.Wrapper | View
    ): Promise<Dialog> {
        const dlg = new Dialog(await activityInstance, title, message);
        if (view) dlg.view = view instanceof View ? view.instance : view;
        if (positiveCallback) dlg.setPositiveButton(positiveCallback);
        if (negativeCallback) dlg.setNegativeButton(negativeCallback);
        return dlg;
    }

    radioGroup(label: string, buttons: string[], callback?: ThisWithIndexCallback<Button>): RadioGroup {
        const group = new RadioGroup(buttons);
        const RadioButton = Java.use("android.widget.RadioButton");
        const labelView = this.textView(label);
        group.instance.addView(labelView.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
        buttons.forEach((text, index) => {
            const button = new View(RadioButton.$new(app.context)) as unknown as Button;
            button.text = text;
            button.textColor = M3.color.onSurface;
            button.onClickListener = () => callback?.call(button, index);
            group.instance.addView(button.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
        });
        return group;
    }

    seekbar(label: string, max: number, min: number = 0, callback?: SeekBarCallback): View {
        const holder: { sb?: SeekBar } = {};
        const container = new Layout(Api.LinearLayout);
        container.orientation = VERTICAL;
        const labelView = makeText(label, 14, M3.color.onSurface);
        const sb = new SeekBar(min);
        sb.max = max;
        if (min > 0) {
            try {
                sb.min = min;
            } catch {
                // Android < 8
            }
        }
        sb.instance.setProgressTintList(colorStateList(M3.color.primary));
        sb.instance.setThumbTintList(colorStateList(M3.color.primary));
        sb.instance.setProgressBackgroundTintList(colorStateList(M3.color.surfaceContainerHighest));
        if (callback) sb.onSeekBarChangeListener = (value: number) => callback.call(sb, value);
        holder.sb = sb;
        container.instance.addView(labelView.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
        container.instance.addView(sb.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
        return container;
    }

    spinner(items: string[], callback?: ThisWithIndexCallback<Spinner>): Spinner {
        const sp = new Spinner(items);
        sp.instance.setBackground(rounded(M3.color.surfaceContainerHighest, M3.shape.large));
        if (callback) {
            sp.onItemSelectedListener = function (index: number) {
                callback.call(sp, index);
            };
        }
        return sp;
    }

    toggle(label: string, callback?: SwitchCallback): Switch {
        const tg = new Switch(label);
        tg.textColor = M3.color.onSurface;
        tg.background = rounded(M3.color.surfaceContainerHighest, M3.shape.large);
        tg.onCheckedChangeListener = function (state: boolean) {
            sharedPreferences.putBool(label, state);
            callback?.call(tg, state);
        };
        return tg;
    }

    textView(label: string): TextView {
        const tv = makeText(label, 13, M3.color.onSurfaceVariant);
        tv.padding = [px(2), px(4), px(2), px(4)];
        return tv;
    }

    // ------------------------------------------------------------------
    // Skeleton: top app bar + navigation rail + content frame
    // ------------------------------------------------------------------

    private buildSkeleton(): void {
        // Top app bar
        const topBar = new Layout(Api.LinearLayout);
        topBar.orientation = HORIZONTAL;
        topBar.instance.setGravity(16); // CENTER_VERTICAL
        topBar.layoutParams = linearParams(MATCH_PARENT, px(56), 0, [px(4), 0, px(4), px(4)]);

        const titleColumn = new Layout(Api.LinearLayout);
        titleColumn.orientation = VERTICAL;
        const titleView = makeText(I18n.t("menu.info.title"), 22, M3.color.onSurface, { bold: true });
        const subtitleView = makeText(I18n.t("menu.m3.subtitle"), 11, M3.color.onSurfaceVariant, { spacing: 0.04 });
        titleColumn.instance.addView(titleView.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
        titleColumn.instance.addView(subtitleView.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
        topBar.instance.addView(titleColumn.instance, linearParams(0, WRAP_CONTENT, 1));

        this.languageChip = this.makeIconButton("translate", M3.color.onSurfaceVariant);
        this.languageChip.onClickListener = () => this.cycleLocale();
        topBar.instance.addView(this.languageChip.instance, linearParams(WRAP_CONTENT, WRAP_CONTENT, 0, [0, 0, px(8), 0]));

        const minimizeButton = this.makeIconButton("minimize", M3.color.onSurface);
        minimizeButton.onClickListener = () => this.minimizeMenu();
        topBar.instance.addView(minimizeButton.instance, linearParams(WRAP_CONTENT, WRAP_CONTENT, 0, [0, 0, px(8), 0]));

        this.exitButton = this.makeIconButton("logout", M3.color.error);
        this.exitButton.instance.setBackground(rounded(withAlpha(M3.color.error, 0.12), M3.shape.huge, withAlpha(M3.color.error, 0.5), 1));
        this.exitButton.onClickListener = () => {
            Logger.info(`[M3Layout] Exit requested (long press to exit)`);
            try {
                const Toast = Java.use("android.widget.Toast");
                const JavaString = Java.use("java.lang.String");
                Toast.makeText(app.context, JavaString.$new(I18n.t("menu.toasts.exit_game")), 0).show();
            } catch {
                // ignore
            }
        };
        this.exitButton.onLongClickListener = () => JavaUtils.exitFromApp();
        topBar.instance.addView(this.exitButton.instance, linearParams(WRAP_CONTENT, WRAP_CONTENT));

        this.me.instance.addView(topBar.instance, topBar.layoutParams);

        // Body: navigation rail + content
        const body = new Layout(Api.LinearLayout);
        body.orientation = HORIZONTAL;
        body.layoutParams = linearParams(MATCH_PARENT, 0, 1);

        const railScroll = new Layout(Api.ScrollView);
        railScroll.instance.setVerticalScrollBarEnabled(false);
        railScroll.instance.setBackground(rounded(M3.color.surfaceContainerLow, M3.shape.huge));
        railScroll.layoutParams = linearParams(px(80), MATCH_PARENT);

        this.rail = new Layout(Api.LinearLayout);
        this.rail.orientation = VERTICAL;
        this.rail.padding = [px(6), px(8), px(6), px(8)];
        railScroll.instance.addView(this.rail.instance, frameParams(MATCH_PARENT, WRAP_CONTENT));

        this.contentFrame = this.layout;
        this.contentFrame.layoutParams = linearParams(0, MATCH_PARENT, 1, [px(12), 0, 0, 0]);

        body.instance.addView(railScroll.instance, railScroll.layoutParams);
        body.instance.addView(this.contentFrame.instance, this.contentFrame.layoutParams);
        this.me.instance.addView(body.instance, body.layoutParams);
    }

    private makeIconButton(iconName: string, color: string): TextView {
        const btn = makeIcon(iconName, 22, color, CENTER);
        btn.padding = [px(9), px(9), px(9), px(9)];
        btn.instance.setBackground(rounded(M3.color.surfaceContainerHigh, M3.shape.huge));
        btn.instance.setClickable(true);
        return btn;
    }

    private minimizeMenu(): void {
        try {
            instance.$icon.visibility = VISIBLE;
            instance.$icon.alpha = config.icon.alpha;
            this.me.visibility = GONE;
        } catch (error) {
            this.logError("minimize", error);
        }
    }

    private cycleLocale(): void {
        const locales = I18n.supportedLocales;
        const currentIndex = Math.max(0, locales.indexOf(I18n.getCurrentLocale()));
        const nextIndex = (currentIndex + 1) % locales.length;
        const nextLocale = locales[nextIndex];
        I18n.changeLocale(nextLocale);
        const Toast = Java.use("android.widget.Toast");
        const JavaString = Java.use("java.lang.String");
        Toast.makeText(app.context, JavaString.$new(I18n.t("menu.toasts.on_locale_changed", I18n.getLocalisedLanguages()[nextIndex])), 0).show();
    }

    // ------------------------------------------------------------------
    // Destinations & cards
    // ------------------------------------------------------------------

    addDestination(id: string, glyph: string, title: string, build: (tab: M3Tab) => void): M3Tab {
        const index = this.tabs.length;
        const tab = new M3Tab(this, index, id, title, glyph);
        this.contentFrame.instance.addView(tab.scroll.instance, frameParams(MATCH_PARENT, MATCH_PARENT));

        const item = new Layout(Api.LinearLayout);
        item.orientation = VERTICAL;
        item.padding = [0, px(4), 0, px(4)];
        item.instance.setClickable(true);
        const itemParams = linearParams(MATCH_PARENT, WRAP_CONTENT, 0, [0, 0, 0, px(6)]);

        const indicator = new Layout(Api.FrameLayout);
        const indicatorBg = rounded(withAlpha(M3.color.secondaryContainer, 0), M3.shape.large);
        indicator.instance.setBackground(indicatorBg);
        const indicatorParams = linearParams(px(56), px(32));
        indicatorParams.gravity.value = 1; // Gravity.CENTER_HORIZONTAL

        const glyphView = makeIcon(glyph, 22, M3.color.onSurfaceVariant, CENTER);
        indicator.instance.addView(glyphView.instance, frameParams(MATCH_PARENT, MATCH_PARENT));

        const label = makeText(title, 11, M3.color.onSurfaceVariant, { bold: true, gravity: CENTER });
        label.padding = [0, px(4), 0, 0];

        item.instance.addView(indicator.instance, indicatorParams);
        item.instance.addView(label.instance, linearParams(MATCH_PARENT, WRAP_CONTENT));

        item.onClickListener = () => this.selectDestination(index, true);
        this.rail.instance.addView(item.instance, itemParams);
        this.railItems.push({ item, indicator, indicatorBg, glyph: glyphView, label });

        this.tabs.push(tab);
        build(tab);
        return tab;
    }

    private selectDestination(index: number, animate: boolean): void {
        if (index < 0 || index >= this.tabs.length) return;
        this.activeTab = index;

        this.tabs.forEach((tab, i) => {
            const active = i === index;
            if (active) {
                tab.scroll.visibility = VISIBLE;
                if (animate) {
                    tab.scroll.instance.setAlpha(0);
                    tab.scroll.instance.setTranslationY(px(18));
                    tab.scroll.instance.animate().alpha(1).translationY(0).setDuration(M3.motion.emphasized).setInterpolator(decelerate(2.2)).start();
                } else {
                    tab.scroll.instance.setAlpha(1);
                    tab.scroll.instance.setTranslationY(0);
                }
            } else {
                tab.scroll.visibility = GONE;
            }
        });

        this.railItems.forEach((railItem, i) => {
            const active = i === index;
            railItem.indicatorBg.setColor(parseColor(active ? M3.color.secondaryContainer : withAlpha(M3.color.secondaryContainer, 0)));
            railItem.indicatorBg.setCornerRadius(px(M3.shape.large));
            railItem.glyph.textColor = active ? M3.color.onSecondaryContainer : M3.color.onSurfaceVariant;
            railItem.label.textColor = active ? M3.color.onSurface : M3.color.onSurfaceVariant;
            if (active && animate) {
                railItem.indicator.instance.setScaleX(0.72);
                railItem.indicator.instance.setScaleY(0.86);
                railItem.indicator.instance.animate().scaleX(1).scaleY(1).setDuration(M3.motion.emphasized).setInterpolator(overshoot(1.6)).start();
                railItem.glyph.instance.setScaleX(0.8);
                railItem.glyph.instance.setScaleY(0.8);
                railItem.glyph.instance.animate().scaleX(1).scaleY(1).setDuration(M3.motion.emphasized).setInterpolator(overshoot(1.8)).start();
            } else {
                railItem.indicator.instance.setScaleX(1);
                railItem.indicator.instance.setScaleY(1);
                railItem.glyph.instance.setScaleX(1);
                railItem.glyph.instance.setScaleY(1);
            }
        });
    }

    finishBuild(): void {
        if (this.tabs.length === 0) return;
        this.selectDestination(0, false);
    }

    createCard(tab: M3Tab, column: Layout, title: string, build: (card: M3Card) => void): void {
        const container = new Layout(Api.LinearLayout);
        container.orientation = VERTICAL;
        container.padding = [px(16), px(14), px(16), px(16)];
        container.instance.setBackground(rounded(M3.color.surfaceContainer, M3.shape.huge));

        const titleView = makeText(title.toUpperCase(), 11, M3.color.primary, { bold: true, spacing: 0.08 });
        titleView.padding = [0, 0, 0, px(8)];
        container.instance.addView(titleView.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));

        const params = Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT);
        params.setMargins(0, 0, 0, px(12));
        column.instance.addView(container.instance, params);

        try {
            build(new M3Card(this, container));
        } catch (error) {
            this.logError(`card:${title}`, error);
        }
    }

    // ------------------------------------------------------------------
    // M3 Expressive widgets
    // ------------------------------------------------------------------

    createSwitch(parent: Layout, label: string, supporting: string | undefined, callback: (checked: boolean) => void, initial = false): M3Toggle {
        const hasSaved = sharedPreferences.contains(label);
        let checked = hasSaved ? sharedPreferences.getBool(label) : initial;

        const row = new Layout(Api.LinearLayout);
        row.orientation = HORIZONTAL;
        row.instance.setGravity(16);
        row.padding = [px(4), px(8), px(2), px(8)];
        row.instance.setClickable(true);

        const textColumn = new Layout(Api.LinearLayout);
        textColumn.orientation = VERTICAL;
        const labelView = makeText(label, 15, M3.color.onSurface);
        textColumn.instance.addView(labelView.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
        if (supporting) {
            const supportView = makeText(supporting, 12, M3.color.onSurfaceVariant);
            const sp = Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT);
            sp.setMargins(0, px(2), 0, 0);
            textColumn.instance.addView(supportView.instance, sp);
        }
        row.instance.addView(textColumn.instance, linearParams(0, WRAP_CONTENT, 1, [0, 0, px(12), 0]));

        const switchBox = new Layout(Api.FrameLayout);
        switchBox.layoutParams = Layout.LinearLayoutParams(px(52), px(32));
        const track = makeView();
        const trackBg = rounded(M3.color.surfaceContainerHighest, M3.shape.large, M3.color.outline, 2);
        track.instance.setBackground(trackBg);
        switchBox.instance.addView(track.instance, frameParams(MATCH_PARENT, MATCH_PARENT));

        const thumb = makeView();
        const thumbBg = circle(M3.color.outline);
        thumb.instance.setBackground(thumbBg);
        switchBox.instance.addView(thumb.instance, frameParams(px(24), px(24), [px(4), px(4), 0, 0]));
        row.instance.addView(switchBox.instance, switchBox.layoutParams);

        let firstPaint = true;
        const paint = (animate: boolean): void => {
            trackBg.setColor(parseColor(checked ? M3.color.primary : M3.color.surfaceContainerHighest));
            trackBg.setStroke(checked ? 0 : Math.max(1, px(2)), parseColor(M3.color.outline));
            trackBg.setCornerRadius(px(M3.shape.large));
            thumbBg.setColor(parseColor(checked ? M3.color.onPrimary : M3.color.outline));
            const targetX = px(checked ? 20 : 0);
            if (animate && !firstPaint) {
                thumb.instance.animate().translationX(targetX).setDuration(M3.motion.standard).setInterpolator(overshoot(1.5)).start();
                thumb.instance.setScaleX(0.85);
                thumb.instance.setScaleY(0.85);
                thumb.instance.animate().scaleX(1).scaleY(1).setDuration(M3.motion.emphasized).setInterpolator(overshoot(1.8)).start();
            } else {
                thumb.instance.setTranslationX(targetX);
            }
            firstPaint = false;
        };
        paint(false);

        row.onClickListener = () => {
            checked = !checked;
            sharedPreferences.putBool(label, checked);
            paint(true);
            try {
                callback(checked);
            } catch (error) {
                this.logError(`switch:${label}`, error);
            }
        };

        parent.instance.addView(row.instance, linearParams(MATCH_PARENT, WRAP_CONTENT, 0, [0, px(2), 0, px(2)]));
        const view = row;
        const toggle: M3Toggle = { view, isChecked: () => checked };

        if (checked) {
            setTimeout(() => {
                if (checked) {
                    try {
                        callback(true);
                    } catch (error) {
                        this.logError(`switch-restore:${label}`, error);
                    }
                }
            }, 0);
        }

        return toggle;
    }

    createButton(parent: Layout, label: string, callback: () => void, style: "filled" | "tonal" | "outlined", longCallback?: () => void): View {
        const bgColor = style === "filled" ? M3.color.primary : style === "tonal" ? M3.color.secondaryContainer : withAlpha(M3.color.secondaryContainer, 0);
        const fgColor = style === "filled" ? M3.color.onPrimary : style === "tonal" ? M3.color.onSecondaryContainer : M3.color.primary;

        const btn = makeText(label, 14, fgColor, { bold: true, gravity: CENTER });
        btn.padding = [px(18), px(12), px(18), px(12)];
        btn.instance.setClickable(true);
        const bg =
            style === "outlined" ? rounded(withAlpha(M3.color.secondaryContainer, 0), M3.shape.large, M3.color.outline, 1) : rounded(bgColor, M3.shape.large);
        btn.instance.setBackground(bg);

        const bounce = (): void => {
            btn.instance.setScaleX(0.96);
            btn.instance.setScaleY(0.96);
            btn.instance.animate().scaleX(1).scaleY(1).setDuration(M3.motion.standard).setInterpolator(overshoot(1.5)).start();
        };

        btn.onClickListener = () => {
            bounce();
            try {
                callback();
            } catch (error) {
                this.logError(`button:${label}`, error);
            }
        };
        if (longCallback) {
            btn.onLongClickListener = () => {
                bounce();
                try {
                    longCallback();
                } catch (error) {
                    this.logError(`button-long:${label}`, error);
                }
            };
        }

        parent.instance.addView(btn.instance, linearParams(MATCH_PARENT, WRAP_CONTENT, 0, [0, px(4), 0, px(4)]));
        return btn;
    }

    createSlider(parent: Layout, label: string, min: number, max: number, initial: number, callback: (value: number) => void): View {
        const container = new Layout(Api.LinearLayout);
        container.orientation = VERTICAL;
        container.padding = [px(4), px(6), px(4), px(6)];

        const header = new Layout(Api.LinearLayout);
        header.orientation = HORIZONTAL;
        header.instance.setGravity(16);
        const labelView = makeText(label, 15, M3.color.onSurface);
        const valueView = makeText(String(initial), 13, M3.color.primary, { bold: true });
        header.instance.addView(labelView.instance, linearParams(0, WRAP_CONTENT, 1));
        header.instance.addView(valueView.instance, Layout.LinearLayoutParams(WRAP_CONTENT, WRAP_CONTENT));

        const clampedMin = Math.max(0, Math.floor(min));
        const clampedMax = Math.max(clampedMin + 1, Math.floor(max));
        const start = Math.max(clampedMin, Math.min(clampedMax, Math.floor(initial)));
        const sb = new SeekBar(start);
        sb.max = clampedMax;
        if (clampedMin > 0) {
            try {
                sb.min = clampedMin;
            } catch {
                // Android < 8
            }
        }
        sb.instance.setPadding(0, 0, 0, 0);
        sb.instance.setSplitTrack(false);
        const tint = colorStateList(M3.color.primary);
        sb.instance.setProgressTintList(tint);
        sb.instance.setThumbTintList(tint);
        sb.instance.setProgressBackgroundTintList(colorStateList(M3.color.surfaceContainerHighest));

        sb.onSeekBarChangeListener = (value: number) => {
            valueView.text = String(value);
            try {
                callback(value);
            } catch (error) {
                this.logError(`slider:${label}`, error);
            }
        };

        container.instance.addView(header.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
        container.instance.addView(sb.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
        parent.instance.addView(container.instance, linearParams(MATCH_PARENT, WRAP_CONTENT, 0, [0, px(4), 0, px(4)]));
        return container;
    }

    createChips(parent: Layout, label: string, options: string[], selectedIndex: number, callback: (index: number) => void): View {
        const container = new Layout(Api.LinearLayout);
        container.orientation = VERTICAL;
        container.padding = [px(4), px(6), px(4), px(6)];

        if (label) {
            const labelView = makeText(label, 13, M3.color.onSurfaceVariant, { bold: true });
            labelView.padding = [0, 0, 0, px(6)];
            container.instance.addView(labelView.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
        }

        const HorizontalScrollView = Java.use("android.widget.HorizontalScrollView");
        const scroller = new Layout(HorizontalScrollView);
        scroller.instance.setHorizontalScrollBarEnabled(false);
        const chipRow = new Layout(Api.LinearLayout);
        chipRow.orientation = HORIZONTAL;

        let selected = Math.max(0, Math.min(options.length - 1, Math.floor(selectedIndex)));
        const chips: TextView[] = [];
        const paint = (): void => {
            chips.forEach((chip, i) => {
                const active = i === selected;
                chip.textColor = active ? M3.color.onSecondaryContainer : M3.color.onSurfaceVariant;
                chip.instance.setTypeface(active ? typeface().DEFAULT_BOLD.value : typeface().DEFAULT.value);
                chip.instance.setBackground(
                    active
                        ? rounded(M3.color.secondaryContainer, M3.shape.large)
                        : rounded(M3.color.surfaceContainerHighest, M3.shape.large, withAlpha(M3.color.outline, 0.5), 1)
                );
            });
        };

        options.forEach((option, index) => {
            const chip = makeText(option, 13, M3.color.onSurfaceVariant, { gravity: CENTER });
            chip.padding = [px(14), px(8), px(14), px(8)];
            chip.instance.setClickable(true);
            const chipParams = Layout.LinearLayoutParams(WRAP_CONTENT, WRAP_CONTENT);
            chipParams.setMargins(0, 0, px(8), px(2));
            chip.onClickListener = () => {
                selected = index;
                chip.instance.setScaleX(0.92);
                chip.instance.setScaleY(0.92);
                chip.instance.animate().scaleX(1).scaleY(1).setDuration(M3.motion.standard).setInterpolator(overshoot(1.6)).start();
                paint();
                try {
                    callback(selected);
                } catch (error) {
                    this.logError(`chips:${label}`, error);
                }
            };
            chips.push(chip);
            chipRow.instance.addView(chip.instance, chipParams);
        });

        paint();
        scroller.instance.addView(chipRow.instance, frameParams(MATCH_PARENT, WRAP_CONTENT));
        container.instance.addView(scroller.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
        parent.instance.addView(container.instance, linearParams(MATCH_PARENT, WRAP_CONTENT, 0, [0, px(4), 0, px(4)]));
        return container;
    }

    createNote(parent: Layout, text: string): TextView {
        const tv = makeText(text, 12, M3.color.onSurfaceVariant);
        tv.padding = [px(4), px(6), px(4), px(6)];
        parent.instance.addView(tv.instance, linearParams(MATCH_PARENT, WRAP_CONTENT));
        return tv;
    }

    private logError(context: string, error: unknown): void {
        if (this.errorsLogged.has(context)) return;
        this.errorsLogged.add(context);
        Logger.warn(`[M3Layout::${context}] ${error instanceof Error ? error.message : String(error)}`);
    }
}
