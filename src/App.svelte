<script>
    import { onMount } from 'svelte';
    import { initGame, startGame, toggleCamera } from './game.js';

    let canvasEl;
    let videoEl;
    let scoreEl;
    let comboEl;

    let hasStarted = false;
    let isLoading = false;
    let isGameOver = false;
    let showWebcam = true;
    let finalScore = 0;

    onMount(() => {
        initGame(canvasEl, videoEl, scoreEl, comboEl, (score) => {
            finalScore = score;
            isGameOver = true;
            hasStarted = false;
        });
    });

    async function start() {
        isLoading = true;
        isGameOver = false;
        await startGame();
        hasStarted = true;
        isLoading = false;
    }

    function handleToggleCamera() {
        showWebcam = toggleCamera();
    }
</script>

<main>
    <div class="game-container">
        <video bind:this={videoEl} playsinline autoplay class="hidden"></video>
        <canvas bind:this={canvasEl}></canvas>

        <!-- HUD — shown only during active game -->
        <div id="hud" class={!hasStarted ? 'hidden' : ''}>
            <div class="top-bar">
                <div class="score-board">
                    <div bind:this={scoreEl} class="score-value">SCORE: 0</div>
                    <div bind:this={comboEl} class="combo-value">COMBO: 0</div>
                </div>
                <button on:click={handleToggleCamera} class="camera-btn">
                    {showWebcam ? '📷 Hide' : '📷 Show'}
                </button>
            </div>

            <div class="gesture-bar">
                <div class="gesture-hint c1">✊ <span>Left Fist</span></div>
                <div class="gesture-hint c2">✋ <span>Left Palm</span></div>
                <div class="gesture-hint c3">✌️ <span>Right Peace</span></div>
                <div class="gesture-hint c4">👍 <span>Right Thumb</span></div>
            </div>
        </div>

        <!-- Start / Game-Over Overlay -->
        {#if !hasStarted}
        <div class="overlay">
            <div class="panel">
                <h1 class="game-title">Air<span>Piano</span></h1>
                <p class="subtitle">Move your hands — make music!</p>

                {#if isGameOver}
                    <div class="game-over-box">
                        <div class="game-over-label">GAME OVER</div>
                        <div class="final-score-row">
                            <span class="score-label">Your Score</span>
                            <span class="score-number">{finalScore}</span>
                        </div>
                        <p class="tip">Keep going — you will get better with practice!</p>
                    </div>
                {:else}
                    <div class="how-to-play">
                        <h2>How to Play</h2>
                        <p class="desc">
                            Coloured shapes fall down the screen.<br>
                            When a shape reaches the bottom line, make the matching hand gesture!
                        </p>
                        <div class="gesture-grid">
                            <div class="gesture-card c1">
                                <span class="big-emoji">✊</span>
                                <strong>Left Fist</strong>
                            </div>
                            <div class="gesture-card c2">
                                <span class="big-emoji">✋</span>
                                <strong>Left Palm</strong>
                            </div>
                            <div class="gesture-card c3">
                                <span class="big-emoji">✌️</span>
                                <strong>Right Peace</strong>
                            </div>
                            <div class="gesture-card c4">
                                <span class="big-emoji">👍</span>
                                <strong>Right Thumb</strong>
                            </div>
                        </div>
                    </div>
                {/if}

                {#if !isLoading}
                    <button on:click={start} class="start-btn">
                        {isGameOver ? '▶  Play Again' : '▶  Start Game'}
                    </button>
                {:else}
                    <div class="loading-text">Loading… please wait</div>
                {/if}
            </div>
        </div>
        {/if}
    </div>
</main>
