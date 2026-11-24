const crcTable = new Uint32Array(256);

for (let index = 0; index < crcTable.length; index += 1) {
    let value = index;

    for (let bit = 0; bit < 8; bit += 1) {
        value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }

    crcTable[index] = value >>> 0;
}

function crc32(data: Buffer): number {
    let value = 0xffffffff;

    for (const byte of data) {
        value = crcTable[(value ^ byte) & 0xff] ^ (value >>> 8);
    }

    return (value ^ 0xffffffff) >>> 0;
}

/** Builds a deterministic, uncompressed UTF-8 archive for test fixtures. */
export function createTestZip(files: Readonly<Record<string, string>>): Buffer {
    const localRecords: Buffer[] = [];
    const centralRecords: Buffer[] = [];
    const paths = Object.keys(files).sort();
    let offset = 0;

    for (const path of paths) {
        const name = Buffer.from(path, 'utf8');
        const data = Buffer.from(files[path], 'utf8');
        const checksum = crc32(data);

        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(0x0800, 6);
        local.writeUInt32LE(checksum, 14);
        local.writeUInt32LE(data.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(name.length, 26);
        localRecords.push(local, name, data);

        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(20, 4);
        central.writeUInt16LE(20, 6);
        central.writeUInt16LE(0x0800, 8);
        central.writeUInt32LE(checksum, 16);
        central.writeUInt32LE(data.length, 20);
        central.writeUInt32LE(data.length, 24);
        central.writeUInt16LE(name.length, 28);
        central.writeUInt32LE(offset, 42);
        centralRecords.push(central, name);

        offset += local.length + name.length + data.length;
    }

    const directory = Buffer.concat(centralRecords);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(paths.length, 8);
    end.writeUInt16LE(paths.length, 10);
    end.writeUInt32LE(directory.length, 12);
    end.writeUInt32LE(offset, 16);

    return Buffer.concat([...localRecords, directory, end]);
}
