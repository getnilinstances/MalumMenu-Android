/**
 * Velocity-styled menu layout for Ethereal.
 *
 * The visual language (window proportions, dark elevated surfaces, accent pill
 * navigation, card columns, two-column layout, inline sliders, select boxes,
 * animated toggles, search dialog and five selectable themes) is adapted from
 * Velocity-Android's ImGui menu (menu.cpp / widgets.inl / layout.inl / hud.inl)
 * to Android views managed through frida-java-menu.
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
    format,
    instance,
    parseColor,
    sharedPreferences,
    toast
} from "frida-java-menu";

import { I18n } from "../../i18n/I18n";
import { Logger } from "../../logger/Logger";

import { THEME_PREFERENCE_KEY, VELOCITY_THEMES, VelocityTheme, withAlpha } from "./Theme";

const GRAVITY_CENTER_VERTICAL = 16;
const GRAVITY_CENTER_VERTICAL_START = 8388627; // Gravity.START | Gravity.CENTER_VERTICAL
const GRAVITY_OVAL = 1;

type JClass = ReturnType<typeof Java.use>;

let rawViewClass: JClass | undefined;
let frameLayoutParamsClass: JClass | undefined;
let colorStateListClass: JClass | undefined;
let typefaceClass: JClass | undefined;
let radioButtonClass: JClass | undefined;

function rawView(): JClass {
    if (!rawViewClass) rawViewClass = Java.use("android.view.View");
    return rawViewClass;
}

function frameLayoutParamsClassRef(): JClass {
    if (!frameLayoutParamsClass) frameLayoutParamsClass = Java.use("android.widget.FrameLayout$LayoutParams");
    return frameLayoutParamsClass;
}

function colorStateList(color: string | number): Java.Wrapper {
    if (!colorStateListClass) colorStateListClass = Java.use("android.content.res.ColorStateList");
    // `valueOf` collides with Object.prototype.valueOf in TypeScript, so call the Java static explicitly
    return (colorStateListClass as unknown as { valueOf(value: number): Java.Wrapper }).valueOf(parseColor(color));
}

function typeface(): JClass {
    if (!typefaceClass) typefaceClass = Java.use("android.graphics.Typeface");
    return typefaceClass;
}

function radioButton(): JClass {
    if (!radioButtonClass) radioButtonClass = Java.use("android.widget.RadioButton");
    return radioButtonClass;
}

function px(value: number): number {
    return Math.round(Api.TypedValue.applyDimension(COMPLEX_UNIT_DIP, value, app.context.getResources().getDisplayMetrics()));
}

function makeView(): View {
    return new View(rawView().$new(app.context));
}

function frameParams(width: number, height: number, left = 0, top = 0): Java.Wrapper {
    const params = frameLayoutParamsClassRef().$new(width, height);
    if (left || top) params.setMargins(left, top, 0, 0);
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

function oval(color: string | number, strokeColor?: string | number, strokeDp = 0): Java.Wrapper {
    const drawable = Api.GradientDrawable.$new();
    drawable.setShape(GRAVITY_OVAL);
    drawable.setColor(parseColor(color));
    if (strokeColor !== undefined && strokeDp > 0) {
        drawable.setStroke(Math.max(1, px(strokeDp)), parseColor(strokeColor));
    }
    return drawable;
}

function makeText(text: string, sizeSp: number, color: string | number, options: { bold?: boolean; gravity?: number; spacing?: number } = {}): TextView {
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

function isPlaceholderLabel(label: string): boolean {
    return /\{\s*[^}\s]+\s*\}/.test(label);
}

function searchLabelFor(label: string): string {
    if (!isPlaceholderLabel(label)) return label;
    return label.split(/\{/)[0].replace(/[:\s-]+$/, "");
}

export interface VelocityToggle {
    view: View;
    isChecked(): boolean;
}

interface SearchEntry {
    label: string;
    category: string;
    pageIndex: number;
    tabIndex: number;
    view: View;
}

interface BuildContext {
    pageIndex: number;
    tabIndex: number;
    cardTitle: string;
}

/** One card column slot inside a Velocity tab. */
export class VelocityCard {
    constructor(
        private readonly layout: VelocityLayout,
        private readonly container: Layout
    ) {}

    toggle(label: string, callback: (state: boolean) => void, initial = false): VelocityToggle {
        return this.layout.createToggle(this.container, label, callback, initial);
    }

    button(label: string, callback: () => void, longCallback?: () => void): View {
        return this.layout.createButton(this.container, label, callback, longCallback);
    }

    seekbar(label: string, max: number, min: number, callback: (value: number) => void, initial?: number): View {
        return this.layout.createSeekbar(this.container, label, max, min, callback, initial);
    }

    radioGroup(label: string, options: string[], callback: (index: number) => void, selectedIndex = 0): View {
        return this.layout.createChoice(this.container, label, options, callback, selectedIndex);
    }

    spinner(options: string[], callback: (index: number) => void, selectedIndex = 0): View {
        return this.layout.createChoice(this.container, undefined, options, callback, selectedIndex);
    }

    textView(text: string): TextView {
        return this.layout.createNote(this.container, text);
    }

    divider(): void {
        this.layout.createDivider(this.container);
    }
}

/** A single tab of a rail page. Holds a vertical scroll view with two card columns. */
export class VelocityTab {
    readonly scroll: Layout;
    readonly row: Layout;
    readonly columns: [Layout, Layout];
    private cardIndex = 0;

    constructor(
        readonly layout: VelocityLayout,
        readonly pageIndex: number,
        readonly tabIndex: number,
        readonly name: string
    ) {
        this.scroll = new Layout(Api.ScrollView);
        this.scroll.instance.setVerticalScrollBarEnabled(false);
        this.scroll.visibility = GONE;

        this.row = new Layout(Api.LinearLayout);
        this.row.orientation = HORIZONTAL;
        this.row.padding = [px(2), px(2), px(2), px(8)];

        const left = new Layout(Api.LinearLayout);
        const right = new Layout(Api.LinearLayout);
        left.orientation = VERTICAL;
        right.orientation = VERTICAL;
        this.columns = [left, right];

        for (const column of this.columns) {
            this.row.instance.addView(column.instance, linearParams(0, WRAP_CONTENT, 1));
        }

        this.scroll.instance.addView(this.row.instance, frameParams(MATCH_PARENT, WRAP_CONTENT));
    }

    /** Adds a card to the requested column (alternates columns when omitted). */
    card(title: string, build: (card: VelocityCard) => void, column?: 0 | 1): void {
        const target = column !== undefined ? column : ((this.cardIndex % 2) as 0 | 1);
        this.cardIndex++;
        this.layout.createCard(this, target, title, build);
    }
}

/** A left-rail page containing one or more top-bar tabs. */
export class VelocityPage {
    readonly tabs: VelocityTab[] = [];

    constructor(
        readonly layout: VelocityLayout,
        readonly index: number,
        readonly id: string,
        readonly title: string,
        readonly icon: string,
        tabNames: string[]
    ) {
        tabNames.forEach((name, i) => {
            this.tabs.push(new VelocityTab(layout, index, i, name));
        });
    }

    tab(index = 0): VelocityTab {
        return this.tabs[index];
    }
}

export class VelocityLayout extends GenericLayout {
    // frida-java-menu's d.ts resolves loosely under NodeNext; declare the inherited
    // GenericLayout members used here so strict type-checking works.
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

    private pages: VelocityPage[] = [];
    private activePage = 0;
    private activeTab: number[] = [];

    private themeIndex = 0;
    private theme: VelocityTheme = VELOCITY_THEMES[0];
    private themeBinders: Array<(theme: VelocityTheme) => void> = [];

    private searchEntries: SearchEntry[] = [];
    private searching = false;
    private searchQuery = "";
    private searchResultBinder?: (theme: VelocityTheme) => void;

    private buildContext: BuildContext | null = null;

    private menuWidthDp = 700;
    private menuHeightDp = 450;
    private meBackground!: Java.Wrapper;

    private leftColumn!: Layout;
    private logoBox!: Layout;
    private logoBg!: Java.Wrapper;
    private logoGlyph!: TextView;
    private railPill!: View;
    private railPillY = -1;
    private railContent!: Layout;
    private pageGlyphs: TextView[] = [];
    private swatchRow!: Layout;
    private swatchViews: View[] = [];

    private rightColumn!: Layout;
    private topBar!: Layout;
    private topSlot!: Layout;
    private topSlotBg!: Java.Wrapper;
    private tabBar!: Layout;
    private tabPill!: View;
    private tabLabels: TextView[] = [];
    private pillAnimPage = -1;
    private pillAnimTabCount = 0;
    private pillAnimWidth = 0;
    private pillAnimX = 0;
    private searchDisplay!: Layout;
    private searchDisplayText!: TextView;
    private utilSearchGlyph!: TextView;
    private utilBackgrounds: Java.Wrapper[] = [];
    private contentFrame!: Layout;
    private searchResultsScroll!: Layout;
    private searchResultsList!: Layout;

    private errorsLogged = new Set<string>();

    constructor(cfg: GenericConfig) {
        super(cfg);

        const theme = VELOCITY_THEMES[0];
        this.title = new TextView();
        this.title.visibility = GONE;
        this.subtitle = new TextView();
        this.subtitle.visibility = GONE;
        this.subtitle.textColor = theme.accent;
        this.subtitle.textSize = 10;
    }

    // ---------------------------------------------------------------------
    // GenericLayout implementation
    // ---------------------------------------------------------------------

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

        this.menuWidthDp = Math.min(700, Math.max(300, Math.floor(widthDp - 16)));
        this.menuHeightDp = Math.min(450, Math.max(240, Math.floor(heightDp - 16)));

        this.meBackground = rounded(this.theme.elevated, 12);
        this.me = new Layout(Api.LinearLayout);
        this.me.orientation = HORIZONTAL;
        this.me.visibility = GONE;
        this.me.padding = [px(8), px(8), px(8), px(8)];
        this.me.instance.setBackground(this.meBackground);
        this.me.layoutParams = Layout.LinearLayoutParams(px(this.menuWidthDp), px(this.menuHeightDp));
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

        this.hide = makeText("−", 16, this.theme.accent, { bold: true, gravity: CENTER });
        this.hide.instance.setContentDescription(config.strings.hide);
        this.hide.onClickListener = () => {
            instance.$icon.visibility = VISIBLE;
            instance.$icon.alpha = 0;
            this.me.visibility = GONE;
            toast(config.strings.hideCallback, 1);
        };
        this.hide.onLongClickListener = () => {
            instance.destroy();
            toast(config.strings.killCallback, 1);
        };

        this.close = makeText("✕", 16, this.theme.accent, { gravity: CENTER });
        this.close.instance.setContentDescription(config.strings.close);
        this.close.onClickListener = () => {
            instance.$icon.visibility = VISIBLE;
            instance.$icon.alpha = config.icon.alpha;
            this.me.visibility = GONE;
        };
    }

    initializeIcon(): void {
        // Icon styling is managed by frida-java-menu's Composer/Icon
    }

    ensureInitialized(): void {
        this.initializeParams();
        this.loadThemePreference();
        this.initializeLayout();
        this.initializeProxy();
        this.initializeMainLayout();
        this.initializeButtons();
        this.buildSkeleton();
    }

    handleAdd(): void {
        // Children are attached synchronously in buildSkeleton / addPage
    }

    handleRemove(): void {
        try {
            this.me.instance.removeAllViews();
        } catch {
            // Already detached
        }
    }

    button(text: string, callback?: ThisCallback<Button>, longCallback?: ThisCallback<Button>): Button {
        const btn = new Button(text);
        btn.allCaps = false;
        btn.instance.setTextSize(13);
        btn.textColor = this.theme.text;
        btn.background = rounded(withAlpha(this.theme.accent, 0.12), 8, withAlpha(this.theme.accent, 0.35), 1);
        btn.padding = [px(12), px(9), px(12), px(9)];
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
        const labelView = this.textView(format(label, ""));
        group.instance.addView(labelView.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));

        buttons.forEach((text, index) => {
            const button = new View(radioButton().$new(app.context)) as unknown as Button;
            button.text = text;
            button.textColor = this.theme.text;
            button.instance.setTextSize(12);
            button.padding = [px(6), px(5), px(6), px(5)];
            button.onClickListener = () => callback?.call(button, index);
            group.instance.addView(button.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
        });

        return group;
    }

    seekbar(label: string, max: number, min: number = 0, callback?: SeekBarCallback): View {
        const holder: { seekBar?: SeekBar } = {};
        const saved = sharedPreferences.getInt(label);
        const initial = saved >= 0 ? saved : min;
        const built = this.buildSeekbar(
            label,
            max,
            min,
            value => {
                if (holder.seekBar) callback?.call(holder.seekBar, value);
            },
            initial
        );
        holder.seekBar = built.seekBar;
        return built.container;
    }

    spinner(items: string[], callback?: ThisWithIndexCallback<Spinner>): Spinner {
        const sp = new Spinner(items);
        sp.instance.setBackground(rounded(withAlpha(this.theme.dark, 0.85), 5, withAlpha(this.theme.accent, 0.3), 1));
        sp.instance.setPopupBackgroundDrawable(rounded(this.theme.elevated, 6, withAlpha(this.theme.accent, 0.3), 1));
        sp.instance.setPadding(px(9), px(6), px(9), px(6));
        const savedIndex = sharedPreferences.getInt(items.join());
        if (savedIndex > -1) sp.selection = savedIndex;
        if (callback) {
            sp.onItemSelectedListener = function (index: number) {
                callback.call(sp, index);
            };
        }
        return sp;
    }

    toggle(label: string, callback?: SwitchCallback): Switch {
        const tg = new Switch(label);
        tg.textColor = this.theme.text;
        tg.background = rounded(withAlpha(this.theme.dark, 0.85), 8, withAlpha(this.theme.accent, 0.25), 1);
        tg.padding = [px(10), px(6), px(10), px(6)];
        tg.onCheckedChangeListener = function (state: boolean) {
            sharedPreferences.putBool(label, state);
            callback?.call(tg, state);
        };
        if (sharedPreferences.getBool(label)) tg.checked = true;
        return tg;
    }

    textView(label: string): TextView {
        const tv = makeText(label, 12, this.theme.text);
        tv.padding = [px(2), px(5), px(2), px(5)];
        this.bindTheme(theme => {
            tv.textColor = theme.text;
        });
        return tv;
    }

    // ---------------------------------------------------------------------
    // Skeleton
    // ---------------------------------------------------------------------

    private loadThemePreference(): void {
        const saved = sharedPreferences.getInt(THEME_PREFERENCE_KEY);
        this.themeIndex = saved >= 0 && saved < VELOCITY_THEMES.length ? saved : 0;
        this.theme = VELOCITY_THEMES[this.themeIndex];
    }

    private bindTheme(binder: (theme: VelocityTheme) => void): void {
        this.themeBinders.push(binder);
        binder(this.theme);
    }

    private applyTheme(index: number): void {
        if (index < 0 || index >= VELOCITY_THEMES.length) return;
        this.themeIndex = index;
        this.theme = VELOCITY_THEMES[index];
        sharedPreferences.putInt(THEME_PREFERENCE_KEY, index);

        for (const binder of this.themeBinders) {
            this.invoke(() => binder(this.theme), "applyTheme");
        }
        this.paintSwatches();
    }

    private invoke(action: () => void, context: string): void {
        try {
            action();
        } catch (error) {
            this.logError(context, error);
        }
    }

    private logError(context: string, error: unknown): void {
        if (this.errorsLogged.has(context)) return;
        this.errorsLogged.add(context);
        Logger.warn(`[VelocityLayout::${context}] ${error instanceof Error ? error.message : String(error)}`);
    }

    private buildSkeleton(): void {
        // Left column: logo, scrollable page rail, theme swatches
        this.leftColumn = new Layout(Api.LinearLayout);
        this.leftColumn.orientation = VERTICAL;
        this.leftColumn.layoutParams = Layout.LinearLayoutParams(px(42), MATCH_PARENT);

        this.logoBox = new Layout(Api.FrameLayout);
        this.logoBox.layoutParams = linearParams(px(42), px(35), 0, [0, 0, 0, px(8)]);
        this.logoBg = rounded(this.theme.accent, 10);
        this.logoBox.instance.setBackground(this.logoBg);
        this.logoGlyph = makeText("E", 18, this.theme.dark, { bold: true, gravity: CENTER });
        this.logoBox.instance.addView(this.logoGlyph.instance, frameParams(MATCH_PARENT, MATCH_PARENT));
        this.leftColumn.instance.addView(this.logoBox.instance, this.logoBox.layoutParams);

        const railScroll = new Layout(Api.ScrollView);
        railScroll.instance.setVerticalScrollBarEnabled(false);
        railScroll.layoutParams = linearParams(px(42), 0, 1);

        this.railContent = new Layout(Api.FrameLayout);
        railScroll.instance.addView(this.railContent.instance, frameParams(MATCH_PARENT, px(4)));

        this.railPill = makeView();
        this.railPill.instance.setBackground(rounded(this.theme.accent, 8));
        this.railContent.instance.addView(this.railPill.instance, frameParams(px(35), px(35), px(4), px(4)));

        this.leftColumn.instance.addView(railScroll.instance, railScroll.layoutParams);

        this.swatchRow = new Layout(Api.LinearLayout);
        this.swatchRow.orientation = HORIZONTAL;
        this.swatchRow.gravity = CENTER;
        this.swatchRow.layoutParams = linearParams(px(42), px(16), 0, [0, px(4), 0, 0]);

        VELOCITY_THEMES.forEach((swatchTheme, index) => {
            const swatch = makeView();
            const params = Layout.LinearLayoutParams(px(7), px(7));
            params.setMargins(px(0.5), 0, px(0.5), 0);
            swatch.layoutParams = params;
            swatch.instance.setClickable(true);
            swatch.onClickListener = () => this.applyTheme(index);
            this.swatchViews.push(swatch);
            this.swatchRow.instance.addView(swatch.instance, params);
            swatch.instance.setBackground(oval(swatchTheme.accent));
        });
        this.leftColumn.instance.addView(this.swatchRow.instance, this.swatchRow.layoutParams);

        // Right column: top bar + content frame
        this.rightColumn = new Layout(Api.LinearLayout);
        this.rightColumn.orientation = VERTICAL;
        this.rightColumn.layoutParams = linearParams(0, MATCH_PARENT, 1, [px(8), 0, 0, 0]);

        this.topBar = new Layout(Api.LinearLayout);
        this.topBar.orientation = HORIZONTAL;
        this.topBar.layoutParams = linearParams(MATCH_PARENT, px(35));
        this.topBar.instance.setGravity(GRAVITY_CENTER_VERTICAL);

        this.topSlot = new Layout(Api.FrameLayout);
        this.topSlot.layoutParams = linearParams(0, px(35), 1);
        this.topSlotBg = rounded(withAlpha(this.theme.dark, 0.55), 10);
        this.topSlot.instance.setBackground(this.topSlotBg);

        this.tabBar = new Layout(Api.FrameLayout);
        this.topSlot.instance.addView(this.tabBar.instance, frameParams(MATCH_PARENT, MATCH_PARENT));

        this.tabPill = makeView();
        this.tabPill.instance.setBackground(rounded(this.theme.accent, 8));

        this.searchDisplay = new Layout(Api.FrameLayout);
        this.searchDisplay.visibility = GONE;
        this.searchDisplay.instance.setClickable(true);
        this.searchDisplay.onClickListener = () => this.openSearchDialog();
        this.searchDisplayText = makeText("", 12, this.theme.text, { gravity: GRAVITY_CENTER_VERTICAL_START });
        this.searchDisplayText.padding = [px(12), 0, px(12), 0];
        this.searchDisplayText.instance.setSingleLine(true);
        this.searchDisplay.instance.addView(this.searchDisplayText.instance, frameParams(MATCH_PARENT, MATCH_PARENT));
        this.topSlot.instance.addView(this.searchDisplay.instance, frameParams(MATCH_PARENT, MATCH_PARENT));

        this.topBar.instance.addView(this.topSlot.instance, this.topSlot.layoutParams);

        // Utility buttons (search / hide / close)
        this.utilSearchGlyph = this.prepareUtilButton(makeText("⌕", 16, this.theme.accent, { gravity: CENTER }));
        this.utilSearchGlyph.onClickListener = () => {
            if (this.searching) this.closeSearch();
            else this.openSearchDialog();
        };
        this.prepareUtilButton(this.hide);
        this.prepareUtilButton(this.close);
        this.topBar.instance.addView(this.utilSearchGlyph.instance, this.utilSearchGlyph.layoutParams);
        this.topBar.instance.addView(this.hide.instance, this.hide.layoutParams);
        this.topBar.instance.addView(this.close.instance, this.close.layoutParams);

        this.rightColumn.instance.addView(this.topBar.instance, this.topBar.layoutParams);

        this.contentFrame = this.layout;
        this.contentFrame.layoutParams = linearParams(MATCH_PARENT, 0, 1, [0, px(8), 0, 0]);

        this.searchResultsScroll = new Layout(Api.ScrollView);
        this.searchResultsScroll.instance.setVerticalScrollBarEnabled(false);
        this.searchResultsScroll.visibility = GONE;
        this.searchResultsList = new Layout(Api.LinearLayout);
        this.searchResultsList.orientation = VERTICAL;
        this.searchResultsList.padding = [px(4), px(4), px(4), px(8)];
        this.searchResultsScroll.instance.addView(this.searchResultsList.instance, frameParams(MATCH_PARENT, WRAP_CONTENT));
        this.contentFrame.instance.addView(this.searchResultsScroll.instance, frameParams(MATCH_PARENT, MATCH_PARENT));

        this.rightColumn.instance.addView(this.contentFrame.instance, this.contentFrame.layoutParams);

        this.me.instance.addView(this.leftColumn.instance, this.leftColumn.layoutParams);
        this.me.instance.addView(this.rightColumn.instance, this.rightColumn.layoutParams);

        this.bindTheme(theme => {
            this.meBackground.setColor(parseColor(theme.elevated));
            this.meBackground.setCornerRadius(px(12));
            this.logoBg.setColor(parseColor(theme.accent));
            this.logoGlyph.textColor = theme.dark;

            this.topSlotBg.setColor(parseColor(withAlpha(theme.dark, 0.55)));
            for (const bg of this.utilBackgrounds) bg.setColor(parseColor(withAlpha(theme.dark, 0.55)));

            this.utilSearchGlyph.textColor = this.searching ? theme.accent : withAlpha(theme.accent, 0.62);
            this.hide.textColor = withAlpha(theme.accent, 0.62);
            this.close.textColor = withAlpha(theme.accent, 0.62);
            this.searchDisplayText.textColor = theme.text;

            const pillBg = rounded(theme.accent, 8);
            this.tabPill.instance.setBackground(pillBg);
            this.railPill.instance.setBackground(rounded(theme.accent, 8));

            this.updatePageVisuals(false);
            this.updateTabVisuals();
            if (this.searchResultBinder) this.searchResultBinder(theme);
        });

        this.paintSwatches();
    }

    private prepareUtilButton(tv: TextView): TextView {
        tv.textSize = 16;
        tv.gravity = CENTER;
        tv.padding = [0, 0, 0, 0];
        tv.instance.setClickable(true);
        const params = Layout.LinearLayoutParams(px(35), px(35));
        params.setMargins(px(4), 0, 0, 0);
        tv.layoutParams = params;
        const bg = rounded(withAlpha(this.theme.dark, 0.55), 10);
        tv.instance.setBackground(bg);
        this.utilBackgrounds.push(bg);
        return tv;
    }

    private paintSwatches(): void {
        this.swatchViews.forEach((swatch, index) => {
            const active = index === this.themeIndex;
            const stroke = active ? this.theme.text : undefined;
            swatch.instance.setBackground(oval(VELOCITY_THEMES[index].accent, stroke, active ? 1.5 : 0));
            swatch.instance.setScaleX(active ? 1.15 : 0.95);
            swatch.instance.setScaleY(active ? 1.15 : 0.95);
        });
    }

    // ---------------------------------------------------------------------
    // Pages & tabs
    // ---------------------------------------------------------------------

    addPage(id: string, title: string, icon: string, tabNames: string[]): VelocityPage {
        const pageIndex = this.pages.length;
        const page = new VelocityPage(this, pageIndex, id, title, icon, tabNames);

        for (const tab of page.tabs) {
            this.contentFrame.instance.addView(tab.scroll.instance, frameParams(MATCH_PARENT, MATCH_PARENT));
        }

        const glyph = makeText(icon, 16, withAlpha(this.theme.accent, 0.6), { bold: true, gravity: CENTER });
        glyph.instance.setClickable(true);
        glyph.onClickListener = () => this.selectPage(pageIndex, 0);
        const glyphParams = frameParams(px(35), px(35), px(4), px(4 + pageIndex * 39));
        this.railContent.instance.addView(glyph.instance, glyphParams);
        this.pageGlyphs.push(glyph);

        this.railContent.layoutParams = frameParams(MATCH_PARENT, px(4 + pageIndex * 39 + 35 + 4));
        this.pages.push(page);
        this.activeTab.push(0);
        return page;
    }

    /** Activates the first page/tab once all pages and cards have been added. */
    finishBuild(): void {
        if (this.pages.length === 0) return;
        this.activePage = 0;
        this.activeTab[0] = 0;
        this.updatePageVisuals(false);
        this.showActiveTab(false);
        this.renderTabs(false);
    }

    selectPage(pageIndex: number, tabIndex = 0, animate = true): void {
        if (pageIndex < 0 || pageIndex >= this.pages.length) return;
        const page = this.pages[pageIndex];
        const safeTab = Math.max(0, Math.min(page.tabs.length - 1, tabIndex));

        if (this.searching) this.closeSearch(false);

        this.activePage = pageIndex;
        this.activeTab[pageIndex] = safeTab;
        this.updatePageVisuals(animate);
        this.showActiveTab(animate);
        this.renderTabs(animate);
    }

    private updatePageVisuals(animatePill: boolean): void {
        this.pageGlyphs.forEach((glyph, index) => {
            glyph.textColor = index === this.activePage ? this.theme.dark : withAlpha(this.theme.accent, 0.6);
        });

        const targetY = px(this.activePage * 39);
        if (this.railPillY < 0 || !animatePill) {
            this.railPill.instance.setTranslationY(targetY);
        } else if (targetY !== this.railPillY) {
            this.railPill.instance.animate().translationY(targetY).setDuration(200).start();
        }
        this.railPillY = targetY;
    }

    private updateTabVisuals(): void {
        const active = this.activeTab[this.activePage] ?? 0;
        this.tabLabels.forEach((label, index) => {
            label.textColor = index === active ? this.theme.dark : withAlpha(this.theme.accent, 0.6);
        });
    }

    private showActiveTab(animate: boolean): void {
        for (let p = 0; p < this.pages.length; p++) {
            const page = this.pages[p];
            for (let t = 0; t < page.tabs.length; t++) {
                const tab = page.tabs[t];
                const active = !this.searching && p === this.activePage && t === this.activeTab[p];
                if (active) {
                    tab.scroll.visibility = VISIBLE;
                    if (animate) {
                        tab.scroll.instance.setAlpha(0);
                        tab.scroll.instance.setTranslationX(px(10));
                        tab.scroll.instance.animate().alpha(1).translationX(0).setDuration(170).start();
                    } else {
                        tab.scroll.instance.setAlpha(1);
                        tab.scroll.instance.setTranslationX(0);
                    }
                } else {
                    tab.scroll.visibility = GONE;
                }
            }
        }

        if (this.searchResultsScroll) {
            this.searchResultsScroll.visibility = this.searching ? VISIBLE : GONE;
        }
    }

    private renderTabs(animate: boolean): void {
        const page = this.pages[this.activePage];
        if (!page) return;

        const tabCount = page.tabs.length;
        if (tabCount === 0) return;

        const bodyWidthPx = px(this.menuWidthDp - 16 - 42 - 8);
        const utilWidthPx = px(35) * 3 + px(4) * 3;
        const topSlotWidthPx = bodyWidthPx - utilWidthPx;
        const tabWidth = Math.max(px(30), Math.floor((topSlotWidthPx - px(8)) / tabCount));
        const targetX = (this.activeTab[this.activePage] ?? 0) * tabWidth;

        this.tabBar.instance.removeAllViews();
        this.tabLabels = [];

        this.tabBar.instance.addView(this.tabPill.instance, frameParams(tabWidth, px(27), px(4), px(4)));
        this.tabPill.instance.setBackground(rounded(this.theme.accent, 8));

        const canAnimate = animate && this.pillAnimPage === this.activePage && this.pillAnimTabCount === tabCount && this.pillAnimWidth === tabWidth;
        const startX = canAnimate ? this.pillAnimX : targetX;
        this.tabPill.instance.setTranslationX(startX);
        if (startX !== targetX) {
            this.tabPill.instance.animate().translationX(targetX).setDuration(200).start();
        }
        this.pillAnimPage = this.activePage;
        this.pillAnimTabCount = tabCount;
        this.pillAnimWidth = tabWidth;
        this.pillAnimX = targetX;

        page.tabs.forEach((tab, index) => {
            const label = makeText(tab.name, 12, withAlpha(this.theme.accent, 0.6), { gravity: CENTER });
            label.instance.setSingleLine(true);
            label.instance.setClickable(true);
            label.onClickListener = () => this.selectPage(this.activePage, index, true);
            const params = frameParams(tabWidth, px(27), px(4) + index * tabWidth, px(4));
            this.tabBar.instance.addView(label.instance, params);
            this.tabLabels.push(label);
        });

        this.updateTabVisuals();
    }

    // ---------------------------------------------------------------------
    // Cards & widgets
    // ---------------------------------------------------------------------

    createCard(tab: VelocityTab, columnIndex: 0 | 1, title: string, build: (card: VelocityCard) => void): void {
        const container = new Layout(Api.LinearLayout);
        container.orientation = VERTICAL;
        container.padding = [px(10), px(8), px(10), px(10)];
        const background = rounded(withAlpha(this.theme.dark, 0.58), 10);
        container.instance.setBackground(background);
        this.bindTheme(theme => {
            background.setColor(parseColor(withAlpha(theme.dark, 0.58)));
        });

        if (title) {
            const titleView = makeText(title.toUpperCase(), 9.5, withAlpha(this.theme.accent, 0.72), { bold: true, spacing: 0.09 });
            titleView.padding = [px(2), 0, px(2), px(5)];
            container.instance.addView(titleView.instance, linearParams(MATCH_PARENT, WRAP_CONTENT));
            this.bindTheme(theme => {
                titleView.textColor = withAlpha(theme.accent, 0.72);
            });
        }

        const params = Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT);
        params.setMargins(px(4), px(4), px(4), px(4));
        tab.columns[columnIndex].instance.addView(container.instance, params);

        const previous = this.buildContext;
        this.buildContext = { pageIndex: tab.pageIndex, tabIndex: tab.tabIndex, cardTitle: title };
        try {
            build(new VelocityCard(this, container));
        } finally {
            this.buildContext = previous;
        }
    }

    private controlParams(): Java.Wrapper {
        const params = Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT);
        params.setMargins(0, px(2), 0, px(2));
        return params;
    }

    private registerControl(label: string, view: View): void {
        const context = this.buildContext;
        if (!context) return;
        const page = this.pages[context.pageIndex];
        const tab = page?.tabs[context.tabIndex];
        if (!page || !tab) return;
        this.searchEntries.push({
            label,
            category: `${page.title} / ${tab.name}`,
            pageIndex: context.pageIndex,
            tabIndex: context.tabIndex,
            view
        });
    }

    createToggle(parent: Layout, label: string, callback: (state: boolean) => void, initial = false): VelocityToggle {
        const hasSaved = sharedPreferences.contains(label);
        let checked = hasSaved ? sharedPreferences.getBool(label) : initial;

        const row = new Layout(Api.LinearLayout);
        row.orientation = HORIZONTAL;
        row.instance.setGravity(GRAVITY_CENTER_VERTICAL);
        row.padding = [px(2), px(5), px(2), px(5)];
        row.instance.setClickable(true);

        const box = new Layout(Api.FrameLayout);
        const boxBg = Api.GradientDrawable.$new();
        box.instance.setBackground(boxBg);
        const check = makeText("✓", 11, this.theme.dark, { bold: true, gravity: CENTER });
        check.instance.setIncludeFontPadding(false);
        box.instance.addView(check.instance, frameParams(MATCH_PARENT, MATCH_PARENT));

        const labelView = makeText(label, 13, this.theme.text);
        labelView.instance.setSingleLine(false);

        row.instance.addView(box.instance, Layout.LinearLayoutParams(px(16), px(16)));
        row.instance.addView(labelView.instance, linearParams(0, WRAP_CONTENT, 1, [px(9), 0, 0, 0]));

        const paint = (theme: VelocityTheme): void => {
            boxBg.setCornerRadius(px(4));
            boxBg.setColor(parseColor(checked ? theme.accent : withAlpha(theme.dark, 0.85)));
            boxBg.setStroke(Math.max(1, px(1)), parseColor(checked ? theme.accent : withAlpha(theme.accent, 0.45)));
            check.textColor = theme.dark;
            check.instance.setAlpha(checked ? 1 : 0);
            labelView.textColor = checked ? theme.text : withAlpha(theme.accent, 0.6);
        };
        this.bindTheme(paint);

        row.onClickListener = () => {
            checked = !checked;
            sharedPreferences.putBool(label, checked);
            if (checked) {
                check.instance.setAlpha(0);
                check.instance.animate().alpha(1).setDuration(140).start();
                box.instance.setScaleX(0.8);
                box.instance.setScaleY(0.8);
                box.instance.animate().scaleX(1).scaleY(1).setDuration(140).start();
            } else {
                check.instance.setAlpha(0);
            }
            paint(this.theme);
            this.invoke(() => callback(checked), `toggle:${label}`);
        };

        parent.instance.addView(row.instance, this.controlParams());
        this.registerControl(label, row);

        // Mirror frida-java-menu's persisted switch behaviour
        if (checked) {
            setTimeout(() => {
                if (checked) this.invoke(() => callback(true), `toggle-restore:${label}`);
            }, 0);
        }

        return { view: row, isChecked: () => checked };
    }

    createButton(parent: Layout, label: string, callback: () => void, longCallback?: () => void): View {
        const btn = makeText(label, 13, this.theme.text, { bold: false, gravity: GRAVITY_CENTER_VERTICAL_START });
        btn.padding = [px(12), px(9), px(12), px(9)];
        btn.instance.setClickable(true);
        btn.instance.setSingleLine(false);
        const background = rounded(withAlpha(this.theme.accent, 0.12), 8, withAlpha(this.theme.accent, 0.35), 1);
        btn.instance.setBackground(background);
        this.bindTheme(theme => {
            background.setColor(parseColor(withAlpha(theme.accent, 0.12)));
            background.setStroke(Math.max(1, px(1)), parseColor(withAlpha(theme.accent, 0.35)));
            background.setCornerRadius(px(8));
            btn.textColor = theme.text;
        });

        btn.onClickListener = () => {
            btn.instance.setAlpha(0.65);
            btn.instance.animate().alpha(1).setDuration(140).start();
            this.invoke(callback, `button:${label}`);
        };
        if (longCallback) {
            btn.onLongClickListener = () => this.invoke(longCallback, `button-long:${label}`);
        }

        parent.instance.addView(btn.instance, this.controlParams());
        this.registerControl(label, btn);
        return btn;
    }

    private buildSeekbar(
        label: string,
        max: number,
        min: number,
        onProgress: (value: number) => void,
        initial?: number
    ): { container: View; seekBar: SeekBar } {
        const clampedMax = Math.max(1, Math.floor(max));
        const clampedMin = Math.max(0, Math.min(clampedMax - 1, Math.floor(min)));
        const start = Math.max(clampedMin, Math.min(clampedMax, Math.floor(initial ?? clampedMin)));
        const hasPlaceholder = isPlaceholderLabel(label);

        const container = new Layout(Api.LinearLayout);
        container.orientation = VERTICAL;
        container.padding = [px(2), px(6), px(2), px(6)];

        const header = new Layout(Api.LinearLayout);
        header.orientation = HORIZONTAL;
        header.instance.setGravity(GRAVITY_CENTER_VERTICAL);

        const labelView = makeText(hasPlaceholder ? format(label, start) : label, 13, this.theme.text);
        const valueView = makeText(String(start), 12, this.theme.accent, { bold: true });
        header.instance.addView(labelView.instance, linearParams(0, WRAP_CONTENT, 1));
        if (!hasPlaceholder) {
            header.instance.addView(valueView.instance, Layout.LinearLayoutParams(WRAP_CONTENT, WRAP_CONTENT));
        }

        const sb = new SeekBar(start);
        sb.max = clampedMax;
        if (clampedMin > 0) {
            try {
                sb.min = clampedMin;
            } catch {
                // setMin requires Android 8+
            }
        }
        sb.instance.setPadding(0, 0, 0, 0);
        sb.instance.setSplitTrack(false);

        const seekParams = Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT);
        seekParams.setMargins(0, px(2), 0, 0);

        this.bindTheme(theme => {
            labelView.textColor = theme.text;
            valueView.textColor = theme.accent;
            const tint = colorStateList(theme.accent);
            sb.instance.setProgressTintList(tint);
            sb.instance.setThumbTintList(tint);
            sb.instance.setProgressBackgroundTintList(colorStateList(withAlpha(theme.accent, 0.18)));
        });

        sb.onSeekBarChangeListener = (progress: number) => {
            if (hasPlaceholder) labelView.text = format(label, progress);
            else valueView.text = String(progress);
            this.invoke(() => onProgress(progress), `seekbar:${label}`);
        };

        container.instance.addView(header.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
        container.instance.addView(sb.instance, seekParams);

        return { container, seekBar: sb };
    }

    createSeekbar(parent: Layout, label: string, max: number, min: number, callback: (value: number) => void, initial?: number): View {
        const built = this.buildSeekbar(label, max, min, callback, initial);
        parent.instance.addView(built.container.instance, this.controlParams());
        this.registerControl(searchLabelFor(label), built.container);
        return built.container;
    }

    private buildChoice(label: string | undefined, options: string[], callback: (index: number) => void, selectedIndex: number): View {
        const container = new Layout(Api.LinearLayout);
        container.orientation = VERTICAL;
        container.padding = [px(2), px(5), px(2), px(5)];

        const caption = label ? makeText(label, 11, withAlpha(this.theme.accent, 0.62)) : undefined;
        if (caption) {
            const captionParams = Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT);
            captionParams.setMargins(0, 0, 0, px(3));
            container.instance.addView(caption.instance, captionParams);
        }

        const selectBg = rounded(withAlpha(this.theme.dark, 0.85), 5, withAlpha(this.theme.accent, 0.3), 1);
        const selectView = makeText("", 12, this.theme.text);
        selectView.padding = [px(9), px(7), px(9), px(7)];
        selectView.instance.setBackground(selectBg);
        selectView.instance.setSingleLine(true);
        selectView.instance.setClickable(true);
        container.instance.addView(selectView.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));

        const list = new Layout(Api.LinearLayout);
        list.orientation = VERTICAL;
        list.visibility = GONE;
        const listParams = Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT);
        listParams.setMargins(0, px(3), 0, 0);
        container.instance.addView(list.instance, listParams);

        let selected = options.length > 0 ? Math.max(0, Math.min(options.length - 1, Math.floor(selectedIndex))) : 0;
        let open = false;
        const optionViews: TextView[] = [];
        const optionBgs: Java.Wrapper[] = [];

        const updateLabel = (): void => {
            selectView.text = `${options[selected] ?? ""}  ▾`;
        };

        const paint = (theme: VelocityTheme): void => {
            if (caption) caption.textColor = withAlpha(theme.accent, 0.62);
            selectBg.setColor(parseColor(withAlpha(theme.dark, 0.85)));
            selectBg.setStroke(Math.max(1, px(1)), parseColor(withAlpha(theme.accent, open ? 0.75 : 0.3)));
            selectBg.setCornerRadius(px(5));
            selectView.textColor = theme.text;
            optionViews.forEach((view, index) => {
                view.textColor = index === selected ? theme.accent : withAlpha(theme.accent, 0.62);
                optionBgs[index].setColor(parseColor(withAlpha(theme.dark, index === selected ? 0.5 : 0.3)));
            });
        };
        this.bindTheme(paint);

        options.forEach((option, index) => {
            const optionView = makeText(option, 12, this.theme.text);
            optionView.padding = [px(10), px(7), px(10), px(7)];
            optionView.instance.setSingleLine(true);
            optionView.instance.setClickable(true);
            const optionBg = rounded(withAlpha(this.theme.dark, 0.3), 5);
            optionView.instance.setBackground(optionBg);
            optionView.onClickListener = () => {
                selected = index;
                open = false;
                list.visibility = GONE;
                updateLabel();
                paint(this.theme);
                this.invoke(() => callback(selected), "choice");
            };
            optionViews.push(optionView);
            optionBgs.push(optionBg);
            const optionParams = Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT);
            optionParams.setMargins(0, px(2), 0, px(2));
            list.instance.addView(optionView.instance, optionParams);
        });

        selectView.onClickListener = () => {
            if (options.length === 0) return;
            open = !open;
            list.visibility = open ? VISIBLE : GONE;
            if (open) {
                list.instance.setAlpha(0);
                list.instance.animate().alpha(1).setDuration(140).start();
            }
            paint(this.theme);
        };

        updateLabel();
        paint(this.theme);
        return container;
    }

    createChoice(parent: Layout, label: string | undefined, options: string[], callback: (index: number) => void, selectedIndex = 0): View {
        const container = this.buildChoice(label, options, callback, selectedIndex);
        parent.instance.addView(container.instance, this.controlParams());
        this.registerControl(label ?? options.join(" / "), container);
        return container;
    }

    createNote(parent: Layout, text: string): TextView {
        const tv = makeText(text, 11, withAlpha(this.theme.accent, 0.62));
        tv.padding = [px(2), px(5), px(2), px(5)];
        this.bindTheme(theme => {
            tv.textColor = withAlpha(theme.accent, 0.62);
        });
        parent.instance.addView(tv.instance, this.controlParams());
        return tv;
    }

    createDivider(parent: Layout): void {
        const divider = makeView();
        divider.layoutParams = Layout.LinearLayoutParams(MATCH_PARENT, Math.max(1, px(1)));
        const bg = rounded(withAlpha(this.theme.accent, 0.12), 1);
        divider.instance.setBackground(bg);
        this.bindTheme(theme => {
            bg.setColor(parseColor(withAlpha(theme.accent, 0.12)));
        });
        const params = Layout.LinearLayoutParams(MATCH_PARENT, Math.max(1, px(1)));
        params.setMargins(0, px(6), 0, px(6));
        parent.instance.addView(divider.instance, params);
    }

    // ---------------------------------------------------------------------
    // Search (Velocity's top-bar search, adapted to an overlay-safe dialog)
    // ---------------------------------------------------------------------

    private openSearchDialog(): void {
        if (this.pages.length === 0) return;
        if (this.searching) {
            this.closeSearch();
            return;
        }

        const EditText = Java.use("android.widget.EditText");
        const input = EditText.$new(app.context);
        input.setHint(Api.JavaString.$new(I18n.t("menu.velocity.search_hint")));
        input.setInputType(Api.InputType.TYPE_CLASS_TEXT.value);
        input.setSingleLine(true);
        input.setTextColor(parseColor(this.theme.text));
        input.setHintTextColor(parseColor(withAlpha(this.theme.accent, 0.55)));

        this.dialog(
            I18n.t("menu.velocity.search"),
            "",
            {
                label: I18n.t("menu.velocity.ok"),
                fn: () => {
                    const text = Java.cast(input, Api.TextView).getText().toString();
                    this.performSearch(text);
                }
            },
            {
                label: I18n.t("menu.velocity.cancel"),
                fn: () => {}
            },
            input
        )
            .then(dialog => dialog.show())
            .catch(error => this.logError("search-dialog", error));
    }

    private performSearch(query: string): void {
        const normalized = query.trim();
        if (!normalized) return;

        this.searchQuery = normalized;
        this.searching = true;
        this.tabBar.visibility = GONE;
        this.searchDisplay.visibility = VISIBLE;
        this.searchDisplayText.text = `⌕  ${normalized}`;
        this.utilSearchGlyph.text = "✕";

        this.populateSearchResults(normalized.toLowerCase());
        this.showActiveTab(false);
        this.searchResultsScroll.visibility = VISIBLE;
    }

    private populateSearchResults(query: string): void {
        this.searchResultsList.instance.removeAllViews();

        const matches = this.searchEntries.filter(entry => {
            return entry.label.toLowerCase().includes(query) || entry.category.toLowerCase().includes(query);
        });

        if (matches.length === 0) {
            const empty = makeText(I18n.t("menu.velocity.no_results"), 12, withAlpha(this.theme.accent, 0.6));
            empty.padding = [px(8), px(10), px(8), px(10)];
            this.searchResultsList.instance.addView(empty.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
            this.searchResultBinder = undefined;
            return;
        }

        const binders: Array<(theme: VelocityTheme) => void> = [];

        matches.slice(0, 80).forEach(entry => {
            const row = new Layout(Api.LinearLayout);
            row.orientation = VERTICAL;
            row.padding = [px(10), px(6), px(10), px(6)];
            row.instance.setClickable(true);
            const rowBg = rounded(withAlpha(this.theme.dark, 0.35), 8);
            row.instance.setBackground(rowBg);

            const labelView = makeText(entry.label, 13, this.theme.text);
            const categoryView = makeText(entry.category, 10, withAlpha(this.theme.accent, 0.55));
            row.instance.addView(labelView.instance, Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT));
            if (entry.category) {
                const categoryParams = Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT);
                categoryParams.setMargins(0, px(1), 0, 0);
                row.instance.addView(categoryView.instance, categoryParams);
            }

            row.onClickListener = () => this.navigateToResult(entry);

            binders.push(theme => {
                rowBg.setColor(parseColor(withAlpha(theme.dark, 0.35)));
                labelView.textColor = theme.text;
                categoryView.textColor = withAlpha(theme.accent, 0.55);
            });

            const params = Layout.LinearLayoutParams(MATCH_PARENT, WRAP_CONTENT);
            params.setMargins(px(2), px(2), px(2), px(2));
            this.searchResultsList.instance.addView(row.instance, params);
        });

        this.searchResultBinder = theme => {
            for (const binder of binders) binder(theme);
        };
    }

    private navigateToResult(entry: SearchEntry): void {
        this.closeSearch(false);
        this.selectPage(entry.pageIndex, entry.tabIndex, true);

        setTimeout(() => {
            this.invoke(() => {
                const tab = this.pages[entry.pageIndex]?.tabs[entry.tabIndex];
                if (tab) {
                    try {
                        tab.scroll.instance.requestChildFocus(entry.view.instance, entry.view.instance);
                    } catch {
                        // Best-effort scroll
                    }
                }

                const view = entry.view.instance;
                const original = view.getBackground();
                view.setBackgroundColor(parseColor(withAlpha(this.theme.accent, 0.25)));
                setTimeout(() => {
                    this.invoke(() => {
                        if (original) view.setBackground(original);
                        else view.setBackgroundColor(parseColor(withAlpha(this.theme.accent, 0)));
                    }, "search-highlight-reset");
                }, 1300);
            }, "search-navigate");
        }, 140);
    }

    private closeSearch(refresh = true): void {
        if (!this.searching) return;

        this.searching = false;
        this.searchQuery = "";
        this.searchResultsList.instance.removeAllViews();
        this.searchResultBinder = undefined;
        this.searchResultsScroll.visibility = GONE;
        this.searchDisplay.visibility = GONE;
        this.tabBar.visibility = VISIBLE;
        this.utilSearchGlyph.text = "⌕";
        this.utilSearchGlyph.textColor = withAlpha(this.theme.accent, 0.62);

        if (refresh) this.showActiveTab(false);
    }
}
