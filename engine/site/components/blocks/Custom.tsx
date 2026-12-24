import { Component, type ReactNode } from 'react';
import { ownSections } from '@/lib/ownSections';
import { markDrawing } from '@/lib/sectionNotice';
import type { OwnSectionData } from '@/types/blocks';
import Notice from './Notice';

/** Keeps the rest of the page when a component fails in the browser. */
class Boundary extends Component<{ name: string; children: ReactNode }, { error?: Error }> {
    override state: { error?: Error } = {};

    static getDerivedStateFromError(error: unknown) {
        return { error: error instanceof Error ? error : new Error(String(error)) };
    }

    override render() {
        const { error } = this.state;
        if (!error) return this.props.children;

        return import.meta.env.DEV ? <Notice text={`custom/sections/${this.props.name}: ${error.message}\nThe console of the browser says more.`} /> : null;
    }
}

function Mark({ name }: { name?: string }) {
    markDrawing(name);
    return null;
}

/** A section that is drawn by a component of the owner. */
export default function Custom({ component, props, content, items, links }: OwnSectionData & { component: string }) {
    const Section = ownSections[component];

    return (
        <Boundary name={component}>
            <Mark name={component} />
            <Section props={props} content={content} items={items} links={links} />
            <Mark />
        </Boundary>
    );
}
