#include "precomp.h"

#include "PostProcessing.h"

PostProcessing *postProcessing = NULL;

PostProcessing::PostProcessing()
:
currentImageInHistory(0)
{
    // Check that the system can use post effects
    if (sf::Shader::IsAvailable() == false)
        return;
        //return EXIT_SUCCESS;

    // Load the effect
    shared_ptr<sf::Shader> Effect(new sf::Shader());
    if (!Effect->LoadFromFile("Shaders/colorize.sfx"))
        0;
        //return EXIT_SUCCESS;

    // Setup the effect parameters
    Effect->SetTexture("framebuffer", sf::Shader::CurrentTexture);
    Effect->SetParameter("grayFraction", 1.0);
    Effect->SetParameter("color", 0.0,1.0,0.0);
    //Effect.SetParameter("framebufferSize",800,600);

    shared_ptr<sf::RenderImage> renderImage(new sf::RenderImage());
    renderImage->Create(app->GetWidth(), app->GetHeight()); 

    postBlurImage.Create(app->GetWidth(),app->GetHeight());

    motionBlurLevel=0;

    //postEffects.push_back(PostEffect(renderImage,Effect));
}

void PostProcessing::run()
{
    //Disable blending
    //glDisable(GL_BLEND); 
    //Disable depth test
    glDisable(GL_DEPTH_TEST);

    imageHistory[currentImageInHistory].CopyScreen(*app);

    if(motionBlurLevel > 0)
    {
        int clampedBlur = min(11, motionBlurLevel);
        if(postEffects.size()==0)
        {
            // Draw motion blur directly onto the main window to avoid an FBO / OpenGL context switch stall
            bool first=true;
            for(int b=(currentImageInHistory+12-clampedBlur)%12;b!=currentImageInHistory;b=(b+1)%12)
            {
                sf::Sprite spr(imageHistory[b]);
                if(first==false)
                {
                    spr.SetBlendMode(sf::Blend::Alpha);
                    spr.SetColor(sf::Color(255,255,255,96));
                }
                first=false;
                app->Draw(spr);
            }
            app->Display();
            currentImageInHistory = (currentImageInHistory+1)%12;
            glDisable(GL_DEPTH_TEST);
            return;
        }
        //Apply motion blur
        postBlurImage.Clear(sf::Color(0,0,0,0));
        bool first=true;
        for(int b=(currentImageInHistory+12-clampedBlur)%12;b!=currentImageInHistory;b=(b+1)%12)
        {
            sf::Sprite spr(imageHistory[b]);
            if(first==false)
            {
                spr.SetBlendMode(sf::Blend::Alpha);
                spr.SetColor(sf::Color(255,255,255,96));
            }
            first=false;
            postBlurImage.Draw(spr);
        }
        postBlurImage.Display();

        currentSprite = sf::Sprite(postBlurImage.GetImage());
    }
    else
    {
        currentSprite = sf::Sprite(imageHistory[currentImageInHistory]);
    }

    if(postEffects.size()==0)
    {
        //Just display the current screen and return
        app->Draw(currentSprite);
        app->Display();
    }
    else
    {

        int lastShaderUsed = -1;

        for(int a=0;a<postEffects.size();a++)
        {
            //postEffects[a].shader->SetTexture("framebuffer", imageHistory[currentImageInHistory]);
            if(a+1==postEffects.size())
            {
                app->Draw(currentSprite,*postEffects[a].shader);
                app->Display();
            }
            else
            {
                postEffects[a].renderImage->Draw(currentSprite,*postEffects[a].shader);
                postEffects[a].renderImage->Display();
                currentSprite = sf::Sprite(postEffects[a].renderImage->GetImage());
            }
        }
    }

    currentImageInHistory = (currentImageInHistory+1)%12;

    //Enable blending
    //glEnable(GL_BLEND); 
    //glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA);
    //Enable depth test
    glDisable(GL_DEPTH_TEST);
}
