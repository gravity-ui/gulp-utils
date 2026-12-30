export function getTranspiledBody(outputText: string): string {
    return outputText.replace(/^"use strict";\r?\n/, '').trim();
}
