const path = require('path');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');

const common = {
  mode: 'production',
  devtool: 'source-map',
  resolve: {
    extensions: ['.ts', '.js'],
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        use: [
          {
            loader: 'ts-loader',
            options: {
              configFile: 'tsconfig.json',
              compilerOptions: {
                declaration: false,
                declarationMap: false,
              },
            },
          },
        ],
        exclude: /node_modules/,
      },
      {
        test: /\.css$/,
        use: [MiniCssExtractPlugin.loader, 'css-loader'],
      },
    ],
  },
};

const esmConfig = {
  ...common,
  name: 'esm',
  entry: ['./src/styles/quill-mermaid-style.css', './src/index.ts'],
  experiments: {
    outputModule: true,
  },
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'quill-mermaid-module.esm.js',
    library: {
      type: 'module',
    },
    module: true,
  },
  externalsType: 'module',
  externals: ['quill', 'parchment', 'mermaid'],
  plugins: [
    new MiniCssExtractPlugin({
      filename: 'quill-mermaid-style.css',
    }),
  ],
};

const cjsConfig = {
  ...common,
  name: 'cjs',
  entry: './src/index.ts',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'quill-mermaid-module.cjs.js',
    library: {
      type: 'commonjs2',
    },
  },
  externalsType: 'commonjs',
  externals: ['quill', 'parchment', 'mermaid'],
};

const umdConfig = {
  ...common,
  name: 'umd',
  entry: './src/index.ts',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'quill-mermaid-module.umd.js',
    library: {
      name: 'QuillMermaidModule',
      type: 'umd',
    },
    globalObject: 'this',
  },
  externals: {
    quill: {
      commonjs: 'quill',
      commonjs2: 'quill',
      amd: 'quill',
      root: 'Quill',
    },
    parchment: {
      commonjs: 'parchment',
      commonjs2: 'parchment',
      amd: 'parchment',
      root: 'Parchment',
    },
    mermaid: {
      commonjs: 'mermaid',
      commonjs2: 'mermaid',
      amd: 'mermaid',
      root: 'mermaid',
    },
  },
};

module.exports = [esmConfig, cjsConfig, umdConfig];
