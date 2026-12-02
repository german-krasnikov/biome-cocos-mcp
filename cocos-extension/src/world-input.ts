import { finite, invalid, stringArg, vectorArg } from './scene-extra';

const BUILTIN_MESH = '1263d74c-8167-4928-91a6-4e2672411f47@';
// Asset IDs used by the Creator 3.8 3D node templates.
const SHAPES = new Map([
    ['box', 'a804a'], ['sphere', '17020'], ['plane', '2e76e'], ['cylinder', '8abdc'], ['cone', '38fd2'],
]);
export const DEFAULT_MATERIAL = '620b6bf3-0369-4560-837f-2a2c00b73c26';

export function rgba(value: unknown): [number, number, number, number] {
    if (!Array.isArray(value) || value.length !== 4 ||
        value.some((channel) => !Number.isInteger(channel) || channel < 0 || channel > 255)) {
        invalid('color must contain four RGBA bytes');
    }
    return [value[0], value[1], value[2], value[3]];
}

export function primitiveInput(primitive: unknown, size: unknown, color: unknown) {
    const shape = stringArg(primitive, 'primitive');
    const mesh = SHAPES.get(shape);
    if (!mesh) invalid('primitive must be box, sphere, plane, cylinder or cone');
    const dims = size == null || (Array.isArray(size) && !size.length) ? null : vectorArg(size, 'size');
    if (dims && Object.values(dims).some((axis) => axis < 0.000001 || axis > 1_000_000)) {
        invalid('size dimensions must be between 0.000001 and 1000000');
    }
    const tint = color == null || (Array.isArray(color) && !color.length) ? null : rgba(color);
    return { shape, mesh_uuid: BUILTIN_MESH + mesh, dims, tint };
}

export function numberIn(value: unknown, key: string, lower: number, upper: number): number {
    const amount = finite(value, key);
    if (amount < lower || amount > upper) invalid(`${key} must be between ${lower} and ${upper}`);
    return amount;
}

export function integerIn(value: unknown, key: string, lower: number, upper: number): number {
    const amount = numberIn(value, key, lower, upper);
    if (!Number.isInteger(amount)) invalid(`${key} must be an integer`);
    return amount;
}
